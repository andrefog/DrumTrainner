import type { Stereo } from "../separate/audio";
import { clampSpeed, isOriginalSpeed, needsPitchStretch } from "../train/speed";
import type { ScoreAudio, StemId } from "../types/score";
import type { AudioClock } from "./AudioClock";
import { monoPrefix, stereoToBuffer, sumMono } from "./mixBuffers";
import { StretchPlayer, sumStereoStems, type StemBufferInput, type StereoMix } from "./stretchPlayer";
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
import { rampAudioParam } from "./midiMix";
import { prerollDelay } from "./transport";
import { planStemStart } from "./stemSync";

/** Master headroom before the soft limiter so summed stems + synth never clip digitally. */
const MASTER_HEADROOM = 0.85;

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
  private stretcher = new StretchPlayer();
  private playing = false;
  private loadGeneration = 0;
  private lastStretchMixKey = "";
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

  hasPlayableAudio(): boolean {
    return this.fullMixBuffer != null || this.buffers.size > 0;
  }

  /** Returns a decoded AudioBuffer suitable for Practice Mode song accompaniment. */
  practiceBackingBuffer(): AudioBuffer | null {
    if (this.fullMixBuffer) return this.fullMixBuffer;
    const ctx = this.clock.ctx;
    const inputs = this.activeMixInputs();
    if (inputs.length === 1) return inputs[0]!.buffer;
    if (inputs.length > 1 && ctx) {
      const stereo = sumStereoStems(inputs, ctx.sampleRate);
      if (stereo) return stereoToBuffer(ctx, stereo, ctx.sampleRate);
    }
    const first = this.buffers.values().next().value;
    return first ?? null;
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

  setFullMixVolume(volume: number) {
    this.router.setFullMixVolume(volume);
    this.applyGains();
  }

  setMaster(volume: number) {
    this.router.setMaster(volume);
    this.applyMaster();
  }

  setSuspended(on: boolean) {
    const prev = this.router.suspended;
    this.router.setSuspended(on);
    this.applyMaster();
    if (on) {
      this.stopSources();
    } else if (prev && this.clock.playing && !this.clock.paused) {
      this.syncToTransport();
    }
  }

  setSilenced(on: boolean) {
    const prev = this.router.silenced;
    this.router.setSilenced(on);
    this.applyMaster();
    if (on) {
      this.stopSources();
    } else if (prev && this.clock.playing && !this.clock.paused) {
      this.syncToTransport();
    }
  }

  private effectiveMasterGain(): number {
    const audible = !this.router.suspended && !this.router.silenced;
    return audible ? this.router.masterVolume * MASTER_HEADROOM : 0;
  }

  private applyMaster() {
    if (!this.master || !this.clock.ctx) return;
    rampAudioParam(this.master.gain, this.effectiveMasterGain(), this.clock.ctx.currentTime);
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
    if (this.clock.playing && !this.clock.paused) this.syncToTransport();
  }

  setFullMix(on: boolean) {
    this.router.setFullMix(on, this.fullMixBuffer != null);
    this.applyGains(false);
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

  longestDuration(): number {
    let longest = this.fullMixBuffer?.duration ?? 0;
    for (const buffer of this.buffers.values()) longest = Math.max(longest, buffer.duration);
    return longest;
  }

  syncToTransport() {
    if (!this.buffers.size && !this.fullMixBuffer) return;
    if (!this.clock.playing || this.clock.paused) {
      this.stopSources();
      return;
    }
    this.startFromBeat(this.clock.currentBeat());
  }

  /**
   * Apply a live playbackRate change while transport is running.
   * Uses the cached AudioWorklet stretcher for glitch-free instant BPM updates when already stretched.
   */
  syncLiveRate() {
    if (!this.buffers.size && !this.fullMixBuffer) return;
    if (!this.clock.playing || this.clock.paused) return;
    const rate = clampSpeed(this.clock.playbackRate);
    const ctx = this.clock.ctx;
    if (
      ctx &&
      ctx.state === "running" &&
      needsPitchStretch(rate) &&
      StretchPlayer.isSupported(ctx) &&
      this.stretcher.isPlaying()
    ) {
      const mixKey = this.currentMixKey();
      const filePos = this.clock.projectedAudioTimeForBeat(this.clock.currentBeat());
      const loopSpan = this.clock.loopFileSpan();
      if (filePos >= 0 && this.stretcher.updateLiveRate(ctx, mixKey, filePos, rate, loopSpan)) {
        this.playing = true;
        return;
      }
    }
    this.syncToTransport();
  }

  stop() {
    this.stopSources();
  }

  isPlaying() {
    return this.playing || this.stretcher.isPlaying();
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
      this.master.gain.value = this.effectiveMasterGain();
      if (typeof ctx.createDynamicsCompressor === "function") {
        const limiter = ctx.createDynamicsCompressor();
        limiter.threshold.value = -2;
        limiter.knee.value = 6;
        limiter.ratio.value = 12;
        limiter.attack.value = 0.003;
        limiter.release.value = 0.12;
        this.master.connect(limiter);
        limiter.connect(this.clock.outputNode());
      } else {
        this.master.connect(this.clock.outputNode());
      }
    }
    for (const id of this.buffers.keys()) {
      if (!this.gains.has(id)) {
        const gain = ctx.createGain();
        gain.connect(this.master);
        this.gains.set(id, gain);
      }
    }
    this.applyGains(false);
  }

  private applyGains(refreshStretch = true) {
    const ctx = this.clock.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const [id, gain] of this.gains) {
      rampAudioParam(gain.gain, this.router.gainFor(id), now);
    }
    if (this.fullMixNode) {
      rampAudioParam(
        this.fullMixNode.gain,
        this.router.fullMixEnabled ? this.router.fullMixVolume : 0,
        now,
      );
    }
    // When playing through the summed-bus time-stretcher, refresh the summed buffer if stem mix changed.
    if (
      refreshStretch &&
      !this.router.silenced &&
      !this.router.suspended &&
      this.clock.playing &&
      !this.clock.paused &&
      needsPitchStretch(clampSpeed(this.clock.playbackRate)) &&
      StretchPlayer.isSupported(ctx)
    ) {
      const nextKey = this.currentMixKey();
      if (nextKey !== this.lastStretchMixKey) {
        this.startFromBeat(this.clock.currentBeat());
      }
    }
  }

  private stopNativeSources() {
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
  }

  private stopSources() {
    this.stopNativeSources();
    this.stretcher.stop();
    this.playing = false;
  }

  private startFromBeat(beat: number) {
    if (this.router.silenced || this.router.suspended) {
      this.stopSources();
      return;
    }
    this.ensureGraph();
    const ctx = this.clock.ctx;
    if (!ctx || ctx.state !== "running") {
      this.stopSources();
      this.playbackError = "O navegador ainda não liberou o áudio. Clique em Play outra vez.";
      return;
    }
    const rate = clampSpeed(this.clock.playbackRate);
    const playable = this.router.fullMixEnabled && this.fullMixBuffer
      ? [this.fullMixBuffer.duration]
      : [...this.buffers.values()].map((buf) => buf.duration);
    const anchorBeat =
      this.clock.silentBeforeBeat != null && beat < this.clock.silentBeforeBeat
        ? this.clock.silentBeforeBeat
        : beat;
    const loopSpan = this.clock.loopFileSpan();
    const plan = planStemStart({
      filePos: this.clock.projectedAudioTimeForBeat(anchorBeat),
      rate,
      audioNow: ctx.currentTime,
      beatTime: this.clock.timeForBeat(anchorBeat),
      durations: playable,
      stretchReady: true,
    });
    if (plan.error === "past-end") {
      this.stopSources();
      this.playbackError = "O playhead já passou do fim do áudio. Use Parar e Zerar para ouvir do início.";
      return;
    }

    // Altered tempo: stream summed active stems through a single SignalsmithStretch AudioWorklet.
    if (needsPitchStretch(rate) && StretchPlayer.isSupported(ctx) && this.master) {
      this.stopNativeSources();
      const mixKey = this.currentMixKey();
      this.lastStretchMixKey = mixKey;
      const duration = this.longestDuration();
      this.playbackError = null;
      this.playing = true;
      const liveSchedule = () => {
        if (!this.clock.playing || this.clock.paused) return null;
        const liveRate = clampSpeed(this.clock.playbackRate);
        const rawBeat = this.clock.currentBeat();
        const liveBeat =
          this.clock.silentBeforeBeat != null && rawBeat < this.clock.silentBeforeBeat
            ? this.clock.silentBeforeBeat
            : rawBeat;
        const rawPos = this.clock.projectedAudioTimeForBeat(liveBeat);
        const clampedPos = rawPos > -1e-4 && rawPos < 0 ? 0 : rawPos;
        const beatTime = this.clock.timeForBeat(liveBeat);
        const now = ctx.currentTime;
        const when = Math.max(now, beatTime) + prerollDelay(clampedPos, liveRate);
        const offsetSec = clampedPos < 0 ? 0 : clampedPos;
        const liveLoop = this.clock.loopFileSpan();
        return {
          when,
          offsetSec,
          rate: liveRate,
          duration,
          ...(liveLoop && liveLoop.b > liveLoop.a
            ? { loopStart: liveLoop.a, loopEnd: Math.min(duration, liveLoop.b) }
            : {}),
        };
      };
      void this.stretcher
        .sync(ctx, this.master, mixKey, () => this.buildStereoMix(ctx.sampleRate), liveSchedule)
        .then((status) => {
          if (status === "superseded") return;
          if (status === "empty") {
            this.playing = false;
            return;
          }
          if (status === "unsupported" && this.clock.playing && !this.clock.paused && !this.stretcher.isPlaying()) {
            if (this.hasAudibleMix()) {
              const live = liveSchedule();
              if (live) this.startNativeAt(ctx, live.when, live.offsetSec, live.rate);
            } else {
              this.playing = false;
            }
          }
        });
      return;
    }

    // Original tempo (1x) or fallback without AudioWorklet: zero-overhead native AudioBufferSourceNodes.
    this.stretcher.stop();
    this.startNativeAt(ctx, plan.when, plan.offsetSec, isOriginalSpeed(rate) ? 1 : rate, loopSpan);
  }

  private startNativeAt(
    ctx: AudioContext,
    when: number,
    offsetSec: number,
    playbackRate: number,
    loopSpan: { a: number; b: number } | null = null,
  ) {
    this.stopNativeSources();
    let started = 0;
    const startOne = (sourceId: StemId, buf: AudioBuffer, gain: GainNode) => {
      if (offsetSec >= buf.duration) return;
      try {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = playbackRate;
        if (loopSpan && loopSpan.b > loopSpan.a + 0.05 && loopSpan.a < buf.duration) {
          src.loop = true;
          src.loopStart = Math.max(0, loopSpan.a);
          src.loopEnd = Math.min(buf.duration, loopSpan.b);
        }
        src.connect(gain);
        src.start(when, offsetSec);
        this.sources.set(sourceId, src);
        started += 1;
      } catch (err) {
        const detail = err instanceof Error ? err.message : "erro ao iniciar";
        this.playbackError = `Falha ao tocar o áudio (${detail}).`;
      }
    };
    if (this.router.fullMixEnabled && this.fullMixBuffer) {
      startOne("vocals", this.fullMixBuffer, this.fullMixGain(ctx));
    } else {
      for (const [id, buf] of this.buffers) {
        const gain = this.gains.get(id);
        if (gain) startOne(id, buf, gain);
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
    rampAudioParam(
      this.fullMixNode.gain,
      this.router.fullMixEnabled ? this.router.fullMixVolume : 0,
      now,
    );
    return this.fullMixNode;
  }

  private activeMixInputs(): StemBufferInput[] {
    if (this.router.fullMixEnabled && this.fullMixBuffer) {
      return this.router.fullMixVolume > 1e-4
        ? [{ buffer: this.fullMixBuffer, gain: this.router.fullMixVolume }]
        : [];
    }
    const inputs: StemBufferInput[] = [];
    for (const id of MIXER_STEM_IDS) {
      const buffer = this.buffers.get(id);
      if (!buffer) continue;
      const gain = this.router.gainFor(id);
      if (gain > 1e-4) inputs.push({ buffer, gain });
    }
    return inputs;
  }

  private hasAudibleMix(): boolean {
    return this.activeMixInputs().length > 0;
  }

  private currentMixKey(): string {
    if (this.router.fullMixEnabled && this.fullMixBuffer) {
      return `g${this.loadGeneration}:full:${this.router.fullMixVolume.toFixed(3)}:${this.fullMixBuffer.length}:${this.fullMixBuffer.sampleRate}`;
    }
    const parts = MIXER_STEM_IDS.map((id) => {
      const buf = this.buffers.get(id);
      return buf ? `${id}:${this.router.gainFor(id).toFixed(3)}:${buf.length}` : "";
    }).filter(Boolean);
    return `g${this.loadGeneration}:${parts.join("|")}`;
  }

  private buildStereoMix(targetSampleRate: number): StereoMix | null {
    return sumStereoStems(this.activeMixInputs(), targetSampleRate);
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
    this.stretcher.invalidate();
    this.lastStretchMixKey = "";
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
