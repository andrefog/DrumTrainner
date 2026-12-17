import type { Stereo } from "../separate/audio";
import { clampSpeed, isOriginalSpeed, needsPitchStretch } from "../train/speed";
import type { ScoreAudio, StemId } from "../types/score";
import type { AudioClock } from "./AudioClock";
import { monoPrefix, stereoToBuffer, sumMono } from "./mixBuffers";
import { stretchBuffer } from "./timeStretch";
import {
  DEFAULT_STEM_MUTE,
  MIXER_STEM_IDS,
  distinctFullMix,
  playbackSkipReason,
  scoreHasMixerAudio,
  stemEntries,
  type StemMuteState,
} from "./stemCatalog";
import { StemRouter } from "./stemRouting";
import { planStemStart } from "./stemSync";

export {
  DEFAULT_STEM_MUTE,
  playbackSkipReason,
  scoreHasMixerAudio,
  type StemMuteState,
};

/**
 * Loads score stems and mixes them against AudioContext, synced to transport origin.
 * Catalog, gain routing, and the start plan live in their own modules.
 */
export class StemMixer {
  private clock: AudioClock;
  private router: StemRouter;
  private buffers = new Map<StemId, AudioBuffer>();
  private gains = new Map<StemId, GainNode>();
  private sources = new Map<StemId, AudioBufferSourceNode>();
  private fullMixBuffer: AudioBuffer | null = null;
  private master: GainNode | null = null;
  private playing = false;
  private loadGeneration = 0;
  private stretched = new Map<string, AudioBuffer>();
  private stretchToken = 0;
  private decodedKey = "";
  private audibleCache: { samples: Float32Array; sampleRate: number } | null | undefined = undefined;
  private analysisCache: { samples: Float32Array; sampleRate: number; kind: "drums" | "raw" } | null | undefined = undefined;
  playbackError: string | null = null;
  userBackingName = "";
  private fullMixNode: GainNode | null = null;

  constructor(clock: AudioClock) {
    this.clock = clock;
    this.router = new StemRouter(DEFAULT_STEM_MUTE);
  }

  getMuteState(): StemMuteState {
    return { ...this.router.mute };
  }

  getSolo(): StemId | null {
    return this.router.solo;
  }

  resetMixControls() {
    this.router.reset(DEFAULT_STEM_MUTE);
    this.applyGains();
  }

  hasStems(): boolean {
    return MIXER_STEM_IDS.some((id) => this.buffers.has(id));
  }

  hasMixerStems(): boolean {
    return MIXER_STEM_IDS.filter((id) => this.buffers.has(id)).length >= 2;
  }

  loadedStemIds(): StemId[] {
    return MIXER_STEM_IDS.filter((id) => this.buffers.has(id));
  }

  hasFullMix(): boolean {
    return this.fullMixBuffer != null;
  }

  audibleMix(): { samples: Float32Array; sampleRate: number } | null {
    if (this.audibleCache !== undefined) return this.audibleCache;
    this.audibleCache = this.mixForSilence();
    return this.audibleCache;
  }

  analysisSource(): { samples: Float32Array; sampleRate: number; kind: "drums" | "raw" } | null {
    if (this.analysisCache !== undefined) return this.analysisCache;
    this.analysisCache = this.mixForAlignment();
    return this.analysisCache;
  }

  async loadFromScoreAudio(audio: ScoreAudio | undefined | null): Promise<boolean> {
    const generation = ++this.loadGeneration;
    if (!audio) {
      this.dropLoadedAudio();
      return false;
    }
    const entries = stemEntries(audio);
    const fullMixUrl = distinctFullMix(audio, entries);
    const key = `${entries.map((entry) => `${entry.id}:${entry.url}`).join("|")}|full:${fullMixUrl ?? ""}`;
    if (key !== "|full:" && key === this.decodedKey && (this.buffers.size || this.fullMixBuffer)) return this.hasMixerStems();

    this.dropLoadedAudio();
    if (generation !== this.loadGeneration) return false;
    if (!entries.length) return false;

    const failures: string[] = [];
    await Promise.all([
      ...entries.map(async ({ id, url }) => {
        const buf = await this.decodeUrl(url, generation, failures, id);
        if (buf && generation === this.loadGeneration) this.buffers.set(id, buf);
      }),
      (async () => {
        if (!fullMixUrl) return;
        const buf = await this.decodeUrl(fullMixUrl, generation, failures, "mix");
        if (buf && generation === this.loadGeneration) this.fullMixBuffer = buf;
      })(),
    ]);

    if (generation !== this.loadGeneration) return false;
    this.noteDecode(entries.length, failures, key);
    this.ensureGraph();
    if (this.clock.playing && !this.clock.paused) this.syncToTransport();
    return this.hasMixerStems();
  }

  setMuted(id: StemId, muted: boolean) {
    this.router.setMuted(id, muted);
    this.applyGains();
  }

  setVolume(id: StemId, volume: number) {
    this.router.setVolume(id, volume);
    this.applyGains();
  }

  setMaster(volume: number) {
    this.router.setMaster(volume);
    this.applyMaster();
  }

  setSuspended(on: boolean) {
    this.router.setSuspended(on);
    this.applyMaster();
  }

  setSilenced(on: boolean) {
    this.router.setSilenced(on);
    this.applyMaster();
  }

  private applyMaster() {
    if (!this.master || !this.clock.ctx) return;
    const now = this.clock.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    const audible = !this.router.suspended && !this.router.silenced;
    this.master.gain.setValueAtTime(audible ? this.router.masterVolume : 0, now);
  }

  /** The chosen file replaces every stem. It is the new full mix on the accompaniment bus. */
  loadUserBacking(buffer: AudioBuffer, name: string) {
    this.loadGeneration += 1;
    this.dropLoadedAudio();
    this.buffers.set("other", buffer);
    this.userBackingName = name;
    this.router.reset(DEFAULT_STEM_MUTE);
    this.router.setMuted("other", false);
    this.router.setMuted("drums", true);
    this.playbackError = null;
    this.decodedKey = "";
    this.ensureGraph();
    this.applyGains();
    if (this.clock.playing && !this.clock.paused) this.syncToTransport();
  }

  setFullMix(on: boolean) {
    this.router.setFullMix(on, this.fullMixBuffer != null);
    this.applyGains();
    if (this.clock.playing && !this.clock.paused) this.syncToTransport();
  }

  loadLocal(parts: {
    sampleRate: number;
    noDrums: Stereo;
    drums: Stereo;
    bass?: Stereo;
    other?: Stereo;
    vocals?: Stereo;
    fullMix: AudioBuffer | null;
  }) {
    this.loadGeneration += 1;
    this.dropLoadedAudio();
    this.fullMixBuffer = parts.fullMix;
    const ctx = this.clock.ensure();
    const put = (id: StemId, stereo?: Stereo) => {
      if (!stereo) return;
      this.buffers.set(id, stereoToBuffer(ctx, stereo, parts.sampleRate));
    };
    if (parts.bass || parts.other || parts.vocals) {
      put("bass", parts.bass);
      put("other", parts.other);
      put("vocals", parts.vocals);
    } else {
      put("other", parts.noDrums);
    }
    put("drums", parts.drums);
    this.decodedKey = "local";
    this.playbackError = this.buffers.size ? null : "A separação não gerou áudio para tocar.";
    this.ensureGraph();
    if (this.clock.playing && !this.clock.paused) this.syncToTransport();
  }

  setSolo(id: StemId | null) {
    this.router.setSolo(id);
    this.applyGains();
  }

  async preparePlaybackRate(rate: number): Promise<void> {
    const next = clampSpeed(rate);
    const token = ++this.stretchToken;
    if (!needsPitchStretch(next)) return;
    const ctx = this.clock.ensure();
    const jobs: { key: string; buffer: AudioBuffer }[] = [];
    for (const [id, buffer] of this.buffers) {
      const key = this.stretchKey(id, buffer, next);
      if (!this.stretched.has(key)) jobs.push({ key, buffer });
    }
    if (this.fullMixBuffer) {
      const key = this.stretchKey("__full", this.fullMixBuffer, next);
      if (!this.stretched.has(key)) jobs.push({ key, buffer: this.fullMixBuffer });
    }
    for (const job of jobs) {
      if (token !== this.stretchToken) return;
      const stretched = await stretchBuffer(ctx, job.buffer, next);
      if (token !== this.stretchToken) return;
      this.stretched.set(job.key, stretched);
    }
  }

  longestDuration(): number {
    let longest = this.fullMixBuffer?.duration ?? 0;
    for (const buffer of this.buffers.values()) longest = Math.max(longest, buffer.duration);
    return longest;
  }

  syncToTransport() {
    if (!this.buffers.size && !this.fullMixBuffer) return;
    if (!this.clock.playing || this.clock.paused || !isOriginalSpeed(this.clock.playbackRate)) {
      this.stopSources();
      return;
    }
    this.startFromBeat(this.clock.currentBeat());
  }

  hasStretchForRate(rate: number): boolean {
    const next = clampSpeed(rate);
    if (!needsPitchStretch(next)) return true;
    return this.hasStretchFor(next);
  }

  stop() {
    this.stopSources();
  }

  isPlaying() {
    return this.playing;
  }

  private noteDecode(entryCount: number, failures: string[], key: string) {
    if (!this.buffers.size && (failures.length || entryCount)) {
      this.playbackError = `Não foi possível decodificar o áudio (${failures.join("; ") || "formato não suportado"}). Nada será tocado além do metrônomo.`;
    } else if (failures.length) {
      this.playbackError = `Algumas faixas não abriram: ${failures.join("; ")}.`;
    } else {
      this.playbackError = null;
      this.decodedKey = key;
    }
  }

  private ensureGraph() {
    const ctx = this.clock.ensure();
    if (!this.master) {
      this.master = ctx.createGain();
      this.master.gain.value = this.router.suspended ? 0 : this.router.masterVolume;
      this.master.connect(ctx.destination);
    }
    for (const id of this.buffers.keys()) {
      if (!this.gains.has(id)) {
        const gain = ctx.createGain();
        gain.connect(this.master);
        this.gains.set(id, gain);
      }
    }
    this.applyGains();
  }

  private applyGains() {
    const ctx = this.clock.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const [id, gain] of this.gains) {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(this.router.gainFor(id), now);
    }
  }

  private stopSources() {
    for (const src of this.sources.values()) {
      try {
        src.stop();
      } catch {
        /* already stopped */
      }
      try {
        src.disconnect();
      } catch {
        /* ignore */
      }
    }
    this.sources.clear();
    this.playing = false;
  }

  private startFromBeat(beat: number) {
    this.ensureGraph();
    this.stopSources();
    const ctx = this.clock.ctx;
    if (!ctx || ctx.state !== "running") {
      this.playbackError = "O navegador ainda não liberou o áudio. Clique em Play outra vez.";
      return;
    }
    const rate = clampSpeed(this.clock.playbackRate);
    const playable = this.router.fullMixEnabled && this.fullMixBuffer
      ? [this.fullMixBuffer.duration]
      : [...this.buffers.values()].map((buf) => buf.duration);
    const plan = planStemStart({
      filePos: this.clock.audioTimeForBeat(beat),
      rate,
      audioNow: ctx.currentTime,
      beatTime: this.clock.timeForBeat(beat),
      durations: playable,
      stretchReady: this.hasStretchFor(rate),
    });
    if (plan.error === "past-end") {
      this.playbackError = "O playhead já passou do fim do áudio. Use Parar e Zerar para ouvir do início.";
      return;
    }
    // When plan.error === "stretching", start immediately using native playbackRate
    // so live tempo changes take effect right away; pitch-stretched audio hot-swaps once ready.
    let started = 0;
    const startOne = (sourceId: StemId, stretchId: string, buf: AudioBuffer, gain: GainNode) => {
      const play = this.bufferForPlayback(stretchId, buf, rate);
      if (plan.offsetSec >= buf.duration) return;
      const bufferOffset = plan.offsetSec / play.stretch;
      if (bufferOffset >= play.buffer.duration) return;
      try {
        const src = ctx.createBufferSource();
        src.buffer = play.buffer;
        src.playbackRate.value = play.playbackRate;
        src.connect(gain);
        src.start(plan.when, bufferOffset);
        this.sources.set(sourceId, src);
        started += 1;
      } catch (err) {
        const detail = err instanceof Error ? err.message : "erro ao iniciar";
        this.playbackError = `Falha ao tocar o áudio (${detail}).`;
      }
    };
    if (this.router.fullMixEnabled && this.fullMixBuffer) {
      startOne("vocals", "__full", this.fullMixBuffer, this.fullMixGain(ctx));
    } else {
      for (const [id, buf] of this.buffers) {
        const gain = this.gains.get(id);
        if (gain) startOne(id, id, buf, gain);
      }
    }
    if (started > 0) this.playbackError = null;
    else if (!this.playbackError && (this.buffers.size || this.fullMixBuffer)) {
      this.playbackError = "Nenhum áudio entrou no relógio.";
    }
    this.playing = started > 0;
  }

  private fullMixGain(ctx: AudioContext): GainNode {
    if (!this.master) this.ensureGraph();
    if (!this.fullMixNode) {
      this.fullMixNode = ctx.createGain();
      this.fullMixNode.connect(this.master!);
    }
    const now = ctx.currentTime;
    this.fullMixNode.gain.cancelScheduledValues(now);
    this.fullMixNode.gain.setValueAtTime(this.router.fullMixEnabled ? 1 : 0, now);
    return this.fullMixNode;
  }

  private stretchKey(id: string, buffer: AudioBuffer, rate: number): string {
    return `${id}:${buffer.length}:${buffer.sampleRate}:${rate.toFixed(3)}`;
  }

  private hasStretchFor(rate: number): boolean {
    if (this.router.fullMixEnabled && this.fullMixBuffer) {
      return this.stretched.has(this.stretchKey("__full", this.fullMixBuffer, rate));
    }
    for (const [id, buffer] of this.buffers) {
      if (!this.stretched.has(this.stretchKey(id, buffer, rate))) return false;
    }
    return true;
  }

  private bufferForPlayback(id: string, original: AudioBuffer, rate: number): { buffer: AudioBuffer; stretch: number; playbackRate: number } {
    if (Math.abs(rate - 1) < 0.001) return { buffer: original, stretch: 1, playbackRate: 1 };
    if (!needsPitchStretch(rate)) return { buffer: original, stretch: 1, playbackRate: rate };
    const cached = this.stretched.get(this.stretchKey(id, original, rate));
    if (!cached) return { buffer: original, stretch: 1, playbackRate: rate };
    return { buffer: cached, stretch: rate, playbackRate: 1 };
  }

  private async decodeUrl(url: string, generation: number, failures: string[], label: string): Promise<AudioBuffer | null> {
    try {
      const res = await fetch(url);
      if (!res.ok) {
        failures.push(`${label}: HTTP ${res.status}`);
        return null;
      }
      const raw = await res.arrayBuffer();
      if (generation !== this.loadGeneration) return null;
      const buf = await this.clock.ensure().decodeAudioData(raw.slice(0));
      if (generation !== this.loadGeneration) return null;
      return buf;
    } catch (err) {
      const detail = err instanceof Error ? err.message : "falha ao decodificar";
      failures.push(`${label}: ${detail}`);
      return null;
    }
  }

  private dropLoadedAudio() {
    this.stopSources();
    this.stretched.clear();
    this.buffers.clear();
    this.fullMixBuffer = null;
    this.router.fullMixEnabled = false;
    this.userBackingName = "";
    this.decodedKey = "";
    this.audibleCache = undefined;
    this.analysisCache = undefined;
  }

  private mixForSilence(): { samples: Float32Array; sampleRate: number } | null {
    if (this.fullMixBuffer && this.fullMixBuffer.length > 1) return monoPrefix(this.fullMixBuffer);
    const parts = [...this.buffers.values()].filter((buffer) => buffer.length > 1);
    if (!parts.length) return null;
    if (parts.length === 1) return monoPrefix(parts[0]);
    return sumMono(parts);
  }

  private mixForAlignment(): { samples: Float32Array; sampleRate: number; kind: "drums" | "raw" } | null {
    const drums = this.buffers.get("drums");
    if (drums && drums.length > 1) return { ...monoPrefix(drums), kind: "drums" };
    const raw = this.fullMixBuffer ?? this.buffers.get("other") ?? this.buffers.get("bass") ?? this.buffers.get("vocals") ?? null;
    if (!raw || raw.length <= 1) return null;
    return { ...monoPrefix(raw), kind: "raw" };
  }
}
