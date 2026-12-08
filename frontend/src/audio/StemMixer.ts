import type { Stereo } from "../separate/audio";
import type { AudioClock } from "./AudioClock";
import type { ScoreAudio, StemId } from "../types/score";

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
  private loadedUrls = "";
  private playing = false;
  private loadGeneration = 0;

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

  async loadFromScoreAudio(audio: ScoreAudio | undefined | null): Promise<boolean> {
    const generation = ++this.loadGeneration;
    this.stopSources();
    this.buffers.clear();
    this.fullMixBuffer = null;
    this.fullMixEnabled = false;
    if (!audio) {
      this.loadedUrls = "";
      return false;
    }

    const entries: { id: StemId; url: string }[] = [];
    for (const id of MIXER_STEM_IDS) {
      const url = audio[STEM_URL_KEYS[id]];
      if (url) entries.push({ id, url });
    }

    // Legacy / fixture two-file scores: drums + drumless backing as "other"
    if (entries.length <= 1 && audio.backing) {
      if (!entries.some((e) => e.id === "other")) {
        entries.push({ id: "other", url: audio.backing });
      }
    }

    const key = entries.map((e) => `${e.id}:${e.url}`).join("|");
    if (key === this.loadedUrls && this.buffers.size) return this.hasMixerStems();
    this.loadedUrls = key;

    if (!entries.length) return false;

    const ctx = this.clock.ensure();
    await Promise.all(
      entries.map(async ({ id, url }) => {
        try {
          const res = await fetch(url);
          if (!res.ok) {
            if (import.meta.env.DEV) {
              console.warn(`[StemMixer] fetch ${url} → ${res.status}`);
            }
            return;
          }
          const raw = await res.arrayBuffer();
          if (generation !== this.loadGeneration) return;
          const buf = await ctx.decodeAudioData(raw.slice(0));
          if (generation !== this.loadGeneration) return;
          this.buffers.set(id, buf);
        } catch (err) {
          if (import.meta.env.DEV) {
            console.warn(`[StemMixer] failed to load ${id} from ${url}`, err);
          }
        }
      }),
    );

    if (generation !== this.loadGeneration) return false;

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
    this.stopSources();
    this.buffers.clear();
    this.fullMixEnabled = false;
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
    this.loadedUrls = "local";
    this.ensureGraph();
    if (this.clock.playing && !this.clock.paused) this.syncToTransport();
  }

  setSolo(id: StemId | null) {
    this.solo = id;
    this.applyGains();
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
      this.master.gain.value = 0.85;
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
    const ctx = this.clock.ensure();
    const filePos = this.clock.audioTimeForBeat(beat);
    const clamped = filePos > -1e-4 && filePos < 0 ? 0 : filePos;
    const delay = clamped < 0 ? -clamped : 0;
    const offsetSec = clamped < 0 ? 0 : clamped;
    const when = Math.max(ctx.currentTime + 0.02, this.clock.timeForBeat(beat)) + delay;

    if (this.fullMixEnabled && this.fullMixBuffer) {
      if (offsetSec < this.fullMixBuffer.duration) {
        const src = ctx.createBufferSource();
        src.buffer = this.fullMixBuffer;
        const gain = this.fullMixGain(ctx);
        src.connect(gain);
        src.start(when, offsetSec);
        this.sources.set("vocals", src);
      }
      this.playing = true;
      return;
    }

    for (const [id, buf] of this.buffers) {
      if (offsetSec >= buf.duration) continue;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const gain = this.gains.get(id)!;
      src.connect(gain);
      src.start(when, offsetSec);
      this.sources.set(id, src);
    }
    this.playing = true;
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
}

function stereoToBuffer(ctx: AudioContext, stereo: Stereo, sampleRate: number): AudioBuffer {
  const length = Math.min(stereo.left.length, stereo.right.length);
  const buffer = ctx.createBuffer(2, Math.max(1, length), sampleRate);
  if (length === 0) return buffer;
  const left = new Float32Array(length);
  const right = new Float32Array(length);
  left.set(stereo.left.subarray(0, length));
  right.set(stereo.right.subarray(0, length));
  buffer.copyToChannel(left, 0);
  buffer.copyToChannel(right, 1);
  return buffer;
}
