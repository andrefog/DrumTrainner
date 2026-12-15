import type { Stereo } from "../separate/audio";
import { clampSpeed } from "../train/speed";
import type { ScoreAudio, StemId } from "../types/score";
import type { AudioClock } from "./AudioClock";
import { monoPrefix, stereoToBuffer, sumMono } from "./mixBuffers";
import { prerollDelay } from "./transport";
import { stretchBuffer } from "./timeStretch";

export type StemMuteState = Record<StemId, boolean>;

/** Default: accompaniment on, drums guide off. */
export const DEFAULT_STEM_MUTE: StemMuteState = {
  vocals: false,
  other: false,
  bass: false,
  drums: true,
};

const STEM_URL_KEYS: Record<StemId, keyof ScoreAudio> = {
  drums: "drums",
  bass: "bass",
  other: "other",
  vocals: "vocals",
};

const MIXER_STEM_IDS: StemId[] = ["vocals", "bass", "other", "drums"];

/**
 * True when the score `audio` contract already has stem URLs the mixer can use.
 * UI should enable Ouvir/Solo from this — do not wait on decode timing.
 */
export function scoreHasMixerAudio(audio: ScoreAudio | null | undefined): boolean {
  if (!audio) return false;
  const named = MIXER_STEM_IDS.map((id) => audio[STEM_URL_KEYS[id]]).filter(
    (u): u is string => typeof u === "string" && u.length > 0,
  );
  if (named.length >= 2) return true;
  // Fixture / legacy: drums + drumless backing is a valid two-bus mix
  if (audio.drums && audio.backing) return true;
  if (named.length >= 1 && audio.backing) return true;
  return false;
}

/**
 * Loads score stems and mixes them against AudioContext, synced to transport origin.
 * Gain nodes handle mute/solo; musical time still comes only from AudioClock.
 */
export class StemMixer {
  private clock: AudioClock;
  private buffers = new Map<StemId, AudioBuffer>();
  private gains = new Map<StemId, GainNode>();
  private sources = new Map<StemId, AudioBufferSourceNode>();
  private mute: StemMuteState = { ...DEFAULT_STEM_MUTE };
  private solo: StemId | null = null;
  private volumes: Partial<Record<StemId, number>> = {};
  private fullMixBuffer: AudioBuffer | null = null;
  private fullMixEnabled = false;
  private master: GainNode | null = null;
  private playing = false;
  private loadGeneration = 0;
  private stretched = new Map<string, AudioBuffer>();
  private stretchToken = 0;
  /** Set only after a decode that kept every requested stem. Failures stay uncached so a retry can run. */
  private decodedKey = "";
  private audibleCache: { samples: Float32Array; sampleRate: number } | null | undefined = undefined;
  private analysisCache: { samples: Float32Array; sampleRate: number; kind: "drums" | "raw" } | null | undefined = undefined;
  /** Shown in the mixer when decode or start fails. Null when playback is fine. */
  playbackError: string | null = null;
  userBackingName = "";
  private masterVolume = 0.85;
  private suspended = false;

  constructor(clock: AudioClock) {
    this.clock = clock;
  }

  getMuteState(): StemMuteState {
    return { ...this.mute };
  }

  getSolo(): StemId | null {
    return this.solo;
  }

  /** Reset mute/solo to trainer defaults (accompaniment on, drums guide off). */
  resetMixControls() {
    this.mute = { ...DEFAULT_STEM_MUTE };
    this.solo = null;
    this.applyGains();
  }

  /** True when accompaniment stems (not only silent fixture drums) are loaded. */
  hasStems(): boolean {
    return (
      this.buffers.has("vocals") ||
      this.buffers.has("bass") ||
      this.buffers.has("other") ||
      this.buffers.has("drums")
    );
  }

  /** Multi-stem Demucs mix available for mute/solo playback. */
  hasMixerStems(): boolean {
    let n = 0;
    for (const id of MIXER_STEM_IDS) {
      if (this.buffers.has(id)) n += 1;
    }
    return n >= 2;
  }

  loadedStemIds(): StemId[] {
    return MIXER_STEM_IDS.filter((id) => this.buffers.has(id));
  }

  /** Original stereo mix, kept so Mix completo can bypass the stems. */
  hasFullMix(): boolean {
    return this.fullMixBuffer != null;
  }

  /**
   * Mono prefix for alignment. The drum stem wins when Demucs has produced one;
   * otherwise the full mix or the single chart file is the raw fallback.
   */
  /**
   * Full song mix for leading-silence detection: the original file when we
   * have it, otherwise every loaded stem summed together. Never the drum
   * stem alone, so a bass or guitar intro is not treated as silence.
   */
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

    if (!this.buffers.size && (failures.length || entries.length)) {
      this.playbackError = `Não foi possível decodificar o áudio (${failures.join("; ") || "formato não suportado"}). Nada será tocado além do metrônomo.`;
    } else if (failures.length) {
      this.playbackError = `Algumas faixas não abriram: ${failures.join("; ")}.`;
    } else {
      this.playbackError = null;
      this.decodedKey = key;
    }

    this.ensureGraph();
    if (this.clock.playing && !this.clock.paused) this.syncToTransport();
    return this.hasMixerStems();
  }

  setMuted(id: StemId, muted: boolean) {
    this.mute[id] = muted;
    this.applyGains();
  }

  /** Linear gain on top of mute/solo. 0 silences the stem even when it is not muted. */
  setVolume(id: StemId, volume: number) {
    this.volumes[id] = Math.min(1, Math.max(0, volume));
    this.applyGains();
  }

  setMaster(volume: number) {
    this.masterVolume = Math.min(1, Math.max(0, volume));
    this.applyMaster();
  }

  /** Silence every stem. Used when a partial kit must not keep playing the mp3. */
  setSuspended(on: boolean) {
    this.suspended = on;
    this.applyMaster();
  }

  private applyMaster() {
    if (!this.master || !this.clock.ctx) return;
    const now = this.clock.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.suspended ? 0 : this.masterVolume, now);
  }

  loadUserBacking(buffer: AudioBuffer, name: string) {
    this.buffers.set("other", buffer);
    this.userBackingName = name;
    this.mute.other = false;
    this.mute.drums = true;
    this.playbackError = null;
    this.ensureGraph();
    this.applyGains();
    if (this.clock.playing && !this.clock.paused) this.syncToTransport();
  }

  setFullMix(on: boolean) {
    this.fullMixEnabled = on && this.fullMixBuffer != null;
    this.applyGains();
    if (this.clock.playing && !this.clock.paused) this.syncToTransport();
  }

  /**
   * Browser separation result. `noDrums` is bass+other+vocals.
   * When the individual stems exist they replace that sum so the mixer can solo them.
   */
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
    this.solo = id;
    this.applyGains();
  }

  /**
   * Build pitch-preserving copies before the clock changes rate.
   * Rate 1 uses the original buffers.
   */
  async preparePlaybackRate(rate: number): Promise<void> {
    const next = clampSpeed(rate);
    const token = ++this.stretchToken;
    if (next >= 0.999) return;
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

  /** Call when transport starts or resumes so stems align to AudioContext origin. */
  syncToTransport() {
    if (!this.buffers.size) return;
    if (!this.clock.playing || this.clock.paused) {
      this.stopSources();
      return;
    }
    this.startFromBeat(this.clock.currentBeat());
  }

  stop() {
    this.stopSources();
  }

  private ensureGraph() {
    const ctx = this.clock.ensure();
    if (!this.master) {
      this.master = ctx.createGain();
      this.master.gain.value = this.suspended ? 0 : this.masterVolume;
      this.master.connect(ctx.destination);
    }
    for (const id of this.buffers.keys()) {
      if (!this.gains.has(id)) {
        const g = ctx.createGain();
        g.connect(this.master);
        this.gains.set(id, g);
      }
    }
    this.applyGains();
  }

  private gainFor(id: StemId): number {
    if (this.fullMixEnabled) return 0;
    const volume = this.volumes[id] ?? 1;
    if (this.solo) return this.solo === id ? volume : 0;
    return this.mute[id] ? 0 : volume;
  }

  private applyGains() {
    const ctx = this.clock.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const [id, g] of this.gains) {
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(this.gainFor(id), now);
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
    const filePos = this.clock.audioTimeForBeat(beat);
    const clamped = filePos > -1e-4 && filePos < 0 ? 0 : filePos;
    const rate = clampSpeed(this.clock.playbackRate);
    const delay = prerollDelay(clamped, rate);
    const offsetSec = clamped < 0 ? 0 : clamped;
    const when = Math.max(ctx.currentTime + 0.02, this.clock.timeForBeat(beat)) + delay;
    const playable = this.fullMixEnabled && this.fullMixBuffer ? [this.fullMixBuffer.duration] : [...this.buffers.values()].map((buf) => buf.duration);
    const skip = playbackSkipReason(offsetSec, playable);

    if (skip === "past-end") {
      this.playbackError = "O playhead já passou do fim do áudio. Use Parar e Zerar para ouvir do início.";
      return;
    }
    if (rate < 0.999 && !this.hasStretchFor(rate)) {
      this.playbackError = "A velocidade ainda está sendo preparada. Clique em Play outra vez.";
      return;
    }

    let started = 0;
    const startOne = (sourceId: StemId, stretchId: string, buf: AudioBuffer, gain: GainNode) => {
      const play = this.bufferForPlayback(stretchId, buf, rate);
      if (offsetSec >= buf.duration) return;
      const bufferOffset = offsetSec / play.stretch;
      if (bufferOffset >= play.buffer.duration) return;
      try {
        const src = ctx.createBufferSource();
        src.buffer = play.buffer;
        src.playbackRate.value = 1;
        src.connect(gain);
        src.start(when, bufferOffset);
        this.sources.set(sourceId, src);
        started += 1;
      } catch (err) {
        const detail = err instanceof Error ? err.message : "erro ao iniciar";
        this.playbackError = `Falha ao tocar o áudio (${detail}).`;
      }
    };

    if (this.fullMixEnabled && this.fullMixBuffer) {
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

  private fullMixNode: GainNode | null = null;

  private fullMixGain(ctx: AudioContext): GainNode {
    if (!this.master) this.ensureGraph();
    if (!this.fullMixNode) {
      this.fullMixNode = ctx.createGain();
      this.fullMixNode.connect(this.master!);
    }
    const now = ctx.currentTime;
    this.fullMixNode.gain.cancelScheduledValues(now);
    this.fullMixNode.gain.setValueAtTime(this.fullMixEnabled ? 1 : 0, now);
    return this.fullMixNode;
  }

  isPlaying() {
    return this.playing;
  }

  private stretchKey(id: string, buffer: AudioBuffer, rate: number): string {
    return `${id}:${buffer.length}:${buffer.sampleRate}:${rate.toFixed(3)}`;
  }

  private hasStretchFor(rate: number): boolean {
    if (this.fullMixEnabled && this.fullMixBuffer) {
      return this.stretched.has(this.stretchKey("__full", this.fullMixBuffer, rate));
    }
    for (const [id, buffer] of this.buffers) {
      if (!this.stretched.has(this.stretchKey(id, buffer, rate))) return false;
    }
    return true;
  }

  private bufferForPlayback(id: string, original: AudioBuffer, rate: number): { buffer: AudioBuffer; stretch: number } {
    if (rate >= 0.999) return { buffer: original, stretch: 1 };
    const cached = this.stretched.get(this.stretchKey(id, original, rate));
    if (!cached) return { buffer: original, stretch: 1 };
    return { buffer: cached, stretch: rate };
  }

  private async decodeUrl(
    url: string,
    generation: number,
    failures: string[],
    label: string,
  ): Promise<AudioBuffer | null> {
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
    this.fullMixEnabled = false;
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

/** Backing URL that is not already one of the stem buses. That file is the full mix. */
function distinctFullMix(audio: ScoreAudio, entries: { url: string }[]): string | null {
  if (!audio.backing) return null;
  if (entries.some((entry) => entry.url === audio.backing)) return null;
  return audio.backing;
}

function stemEntries(audio: ScoreAudio): { id: StemId; url: string }[] {
  const entries: { id: StemId; url: string }[] = [];
  for (const id of MIXER_STEM_IDS) {
    const url = audio[STEM_URL_KEYS[id]];
    if (url) entries.push({ id, url });
  }
  // Legacy / fixture two-file scores: drums + drumless backing as "other"
  if (entries.length <= 1 && audio.backing && !entries.some((entry) => entry.id === "other")) {
    entries.push({ id: "other", url: audio.backing });
  }
  return entries;
}

/** Why a file position cannot start a buffer. */
export function playbackSkipReason(filePos: number, durations: number[]): "past-end" | null {
  const longest = durations.reduce((max, dur) => Math.max(max, dur), 0);
  if (longest > 0 && filePos >= longest - 0.02) return "past-end";
  return null;
}
