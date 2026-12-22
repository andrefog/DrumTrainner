import type { PieceId } from "../types/score";
import {
  DEFAULT_ROOM_AMBIENCE,
  DrumMasterBus,
  ROOM_REVERB_DURATION_SEC,
  generateRoomImpulseResponse,
} from "./drumSampleBus";
import {
  CANONICAL_DRUM_SAMPLE_VOICES,
  DEFAULT_ACOUSTIC_MANIFEST_PATH,
  DRUM_VELOCITY_LAYERS,
  SHARED_SAMPLE_ASSET_CACHE,
  SampleAssetCache,
  findLeadingSilenceOffsetSec,
  isHtmlContentType,
  isNonAudioContentType,
  isSafeRelativeSamplePath,
  looksLikeHtmlPayload,
  normalizeSampleManifest,
  parseSampleManifestText,
  resolveDefaultManifestUrl,
  resolveSampleFileUrl,
  type CanonicalDrumSampleVoice,
  type DrumVelocityLayer,
  type NormalizedSampleManifest,
  type NormalizedVoiceManifest,
  type SampleFileDescriptor,
} from "./drumSampleManifest";

export {
  CANONICAL_DRUM_SAMPLE_VOICES,
  DEFAULT_ACOUSTIC_MANIFEST_PATH,
  DEFAULT_ROOM_AMBIENCE,
  DRUM_VELOCITY_LAYERS,
  ROOM_REVERB_DURATION_SEC,
  SHARED_SAMPLE_ASSET_CACHE,
  SampleAssetCache,
  findLeadingSilenceOffsetSec,
  generateRoomImpulseResponse,
  isHtmlContentType,
  isNonAudioContentType,
  isSafeRelativeSamplePath,
  looksLikeHtmlPayload,
  normalizeSampleManifest,
  parseSampleManifestText,
  resolveDefaultManifestUrl,
  resolveSampleFileUrl,
};
export type {
  CanonicalDrumSampleVoice,
  DrumVelocityLayer,
  NormalizedSampleManifest,
  NormalizedVoiceManifest,
  SampleFileDescriptor,
};

export type DrumKitSoundMode = "acoustic" | "synth";

export const VELOCITY_SOFT_MAX = 68;
export const VELOCITY_NORMAL_MAX = 108;
export const VELOCITY_GAIN_EXPONENT = 1.4;
export const HIHAT_CHOKE_FADE_SEC = 0.03;
export const FLAM_GRACE_LEAD_SEC = 0.028;
export const FLAM_GRACE_GAIN_RATIO = 0.35;
export const MICRO_VARIATION_DETUNE_CENTS = 6;
export const MICRO_VARIATION_GAIN_SPREAD = 0.04;
const PREVIEW_REPEAT_WINDOW_SEC = 1.5;

export type DrumSynthFallback = (
  pieceId: PieceId,
  when: number,
  velocity: number,
  gainScale: number,
  destination?: AudioNode,
) => boolean;

export type PlayHitOptions = {
  /** Schedule a real flam: soft grace hit (~28 ms before, 0.35x gain) + main hit. */
  flam?: boolean;
  /** True for preview/audition playback so consecutive repeats receive subtle micro-variation. */
  isPreview?: boolean;
  /** Optional per-hit override for subtle repeat micro-variation. */
  microVariation?: boolean;
  /** External linear volume multiplier (e.g. masterVolume * padVolume). Defaults to 1. */
  gainScale?: number;
  /** Optional downstream AudioNode (e.g. per-drum-group GainNode feeding the master bus). */
  destination?: AudioNode;
};

export type DrumSampleEngineOptions = {
  manifestUrl?: string;
  fetchImpl?: typeof fetch;
  fallback?: DrumSynthFallback;
  onChokeOpenHat?: (when: number) => void;
  mode?: DrumKitSoundMode;
  roomAmbience?: number;
  microVariationEnabled?: boolean;
  random?: () => number;
  assetCache?: SampleAssetCache;
};

export type FlamSchedulePlan = {
  readonly graceWhen: number;
  readonly mainWhen: number;
  readonly graceLayer: "soft";
  readonly mainLayer: DrumVelocityLayer;
  readonly graceGain: number;
  readonly mainGain: number;
  readonly graceFallbackVelocity: number;
};

type DecodedSample = {
  readonly file: string;
  readonly buffer: AudioBuffer;
  readonly startOffsetSec: number;
  readonly gain: number;
};

type DecodedVoiceKit = {
  readonly layers: Record<DrumVelocityLayer, DecodedSample[]>;
};

type ActiveOpenHat = {
  readonly source: AudioBufferSourceNode;
  readonly gain: GainNode;
  readonly startTime: number;
  endTime: number;
  readonly peakGain: number;
  chokedAt: number | null;
};

type SingleStrikeParams = {
  readonly layerOverride?: DrumVelocityLayer;
  readonly gainOverride?: number;
  readonly gainScale: number;
  readonly isPreview: boolean;
  readonly microVariation?: boolean;
  readonly trackRepeat: boolean;
  readonly destination?: AudioNode;
};

/** Clamp a MIDI velocity into the canonical [1..127] range. */
export function clampVelocity(velocity: number): number {
  if (!Number.isFinite(velocity)) return 100;
  return Math.max(1, Math.min(127, velocity));
}

/** Map MIDI velocity (1..127) to its dynamic layer: <=68 soft, 69..108 normal, >=109 accent. */
export function selectVelocityLayer(velocity: number): DrumVelocityLayer {
  const v = clampVelocity(velocity);
  if (v <= VELOCITY_SOFT_MAX) return "soft";
  if (v <= VELOCITY_NORMAL_MAX) return "normal";
  return "accent";
}

/** Non-linear perceptual volume curve for drum velocity (`(velocity / 127) ^ 1.4`). */
export function computeVelocityGain(velocity: number): number {
  const norm = clampVelocity(velocity) / 127;
  return Math.pow(norm, VELOCITY_GAIN_EXPONENT);
}

/** Gentle low-pass cutoff used to emulate ghost/soft hits when a voice has only 1 sample layer. */
export function computeSoftLowpassHz(velocity: number): number {
  const ratio = Math.min(VELOCITY_SOFT_MAX, clampVelocity(velocity)) / VELOCITY_SOFT_MAX;
  return 2200 + ratio * 3800;
}

/** Compute grace + main timing, layers, and gains for a real drum flam. */
export function computeFlamPlan(
  mainWhen: number,
  velocity: number,
  nowSec: number,
  immediate = false,
): FlamSchedulePlan {
  const vel = clampVelocity(velocity);
  const effectiveMainWhen = immediate ? nowSec + FLAM_GRACE_LEAD_SEC : mainWhen;
  const graceWhen = immediate ? nowSec : Math.max(nowSec, effectiveMainWhen - FLAM_GRACE_LEAD_SEC);
  const mainGain = computeVelocityGain(vel);
  return {
    graceWhen,
    mainWhen: effectiveMainWhen,
    graceLayer: "soft",
    mainLayer: selectVelocityLayer(vel),
    graceGain: mainGain * FLAM_GRACE_GAIN_RATIO,
    mainGain,
    graceFallbackVelocity: Math.max(1, Math.round(vel * FLAM_GRACE_GAIN_RATIO)),
  };
}

/** Subtle repeat humanization: detune within ±6 cents and ±4% linear gain. */
export function computeMicroVariation(
  random: () => number,
): { detuneCents: number; gainFactor: number } {
  const rDetune = clampUnit(random()) * 2 - 1;
  const rGain = clampUnit(random()) * 2 - 1;
  return {
    detuneCents: rDetune * MICRO_VARIATION_DETUNE_CENTS,
    gainFactor: 1 + rGain * MICRO_VARIATION_GAIN_SPREAD,
  };
}

/** Non-repeating round-robin index picker per voice/layer key. */
export class RoundRobinPicker {
  private lastIndex = new Map<string, number>();

  constructor(private readonly random: () => number = Math.random) {}

  next(key: string, count: number): number {
    if (count <= 0) return -1;
    if (count === 1) {
      this.lastIndex.set(key, 0);
      return 0;
    }
    const prev = this.lastIndex.get(key);
    if (prev === undefined || prev < 0 || prev >= count) {
      const idx = Math.floor(clampUnit(this.random()) * count);
      this.lastIndex.set(key, idx);
      return idx;
    }
    const offset = Math.floor(clampUnit(this.random()) * (count - 1));
    const idx = offset >= prev ? offset + 1 : offset;
    this.lastIndex.set(key, idx);
    return idx;
  }

  reset(): void {
    this.lastIndex.clear();
  }
}

const LAYER_FALLBACK_ORDER: Readonly<Record<DrumVelocityLayer, readonly DrumVelocityLayer[]>> = {
  soft: ["soft", "normal", "accent"],
  normal: ["normal", "accent", "soft"],
  accent: ["accent", "normal", "soft"],
};

/**
 * Decoupled acoustic drum sample engine powered by Web Audio AudioBuffers.
 * Supports velocity layers, non-repeating round-robin, hi-hat choke groups,
 * real flams, leading-silence auto-trim, subtle preview micro-variation,
 * native Master Bus FX (compressor + procedural room reverb), and automatic
 * per-voice fallback to the existing Web Audio synthesizer.
 */
export class DrumSampleEngine {
  private readonly manifestUrl: string;
  private readonly fetchImpl: typeof fetch | null;
  private readonly fallback: DrumSynthFallback | null;
  private readonly onChokeOpenHat: ((when: number) => void) | null;
  private readonly random: () => number;
  private readonly assetCache: SampleAssetCache;
  private readonly bus: DrumMasterBus;
  private readonly roundRobin: RoundRobinPicker;

  private mode: DrumKitSoundMode;
  private microVariationEnabled: boolean;
  private decodedCtx: AudioContext | null = null;
  private decodedVoices = new Map<PieceId, DecodedVoiceKit>();
  private loadPromise: Promise<boolean> | null = null;
  private loadGeneration = 0;
  private activeOpenHats: ActiveOpenHat[] = [];
  private lastPreviewVoice: PieceId | null = null;
  private lastPreviewTime = Number.NEGATIVE_INFINITY;

  constructor(options: DrumSampleEngineOptions = {}) {
    this.manifestUrl = options.manifestUrl ?? resolveDefaultManifestUrl();
    this.fetchImpl =
      options.fetchImpl ??
      (typeof globalThis.fetch === "function" ? globalThis.fetch.bind(globalThis) : null);
    this.fallback = options.fallback ?? null;
    this.onChokeOpenHat = options.onChokeOpenHat ?? null;
    this.random = options.random ?? Math.random;
    // Isolate test/custom fetchers automatically unless a cache is explicitly passed
    this.assetCache =
      options.assetCache ?? (options.fetchImpl ? new SampleAssetCache() : SHARED_SAMPLE_ASSET_CACHE);
    this.mode = options.mode === "synth" ? "synth" : "acoustic";
    this.microVariationEnabled = options.microVariationEnabled ?? true;
    this.bus = new DrumMasterBus(options.roomAmbience ?? DEFAULT_ROOM_AMBIENCE);
    this.roundRobin = new RoundRobinPicker(this.random);
  }

  getMode(): DrumKitSoundMode {
    return this.mode;
  }

  setMode(mode: DrumKitSoundMode): void {
    this.mode = mode === "synth" ? "synth" : "acoustic";
  }

  getRoomAmbience(): number {
    return this.bus.getRoomAmbience();
  }

  setRoomAmbience(wet: number): void {
    this.bus.setRoomAmbience(wet);
  }

  getMicroVariationEnabled(): boolean {
    return this.microVariationEnabled;
  }

  setMicroVariationEnabled(enabled: boolean): void {
    this.microVariationEnabled = Boolean(enabled);
  }

  hasLoadedVoice(voice: PieceId): boolean {
    const kit = this.decodedVoices.get(voice);
    if (!kit) return false;
    return (
      kit.layers.soft.length > 0 ||
      kit.layers.normal.length > 0 ||
      kit.layers.accent.length > 0
    );
  }

  /** Expose master FX nodes for diagnostics and unit tests. */
  getMasterBusNodes() {
    return this.bus.nodes();
  }

  /** Ensure and return the Master Bus input node (allows per-group guide GainNodes to inherit FX). */
  ensureMasterInput(ctx: AudioContext): AudioNode {
    return this.bus.ensure(ctx);
  }

  /**
   * Lazily load and decode the manifest and all available sample files for `ctx`.
   * Safe against 404, Cloudflare Pages SPA 200 HTML fallback, malformed JSON,
   * and decodeAudioData errors — never throws an unhandled rejection.
   */
  preload(ctx: AudioContext): Promise<boolean> {
    if (this.decodedCtx === ctx && this.loadPromise) {
      return this.loadPromise;
    }

    if (this.decodedCtx !== ctx) {
      this.decodedCtx = ctx;
      this.decodedVoices.clear();
      this.activeOpenHats = [];
      this.loadGeneration += 1;
    }

    if (!this.fetchImpl) {
      this.loadPromise = Promise.resolve(false);
      return this.loadPromise;
    }

    const generation = this.loadGeneration;
    const task = this.loadIntoContext(ctx, generation).catch(() => false);
    this.loadPromise = task;
    return task;
  }

  /**
   * Schedule a drum voice strictly at AudioContext time `when` (or `ctx.currentTime` if null).
   * Falls back seamlessly to the synthesizer per voice when in synth mode or sample is unavailable.
   */
  playHit(
    ctx: AudioContext,
    voice: PieceId,
    when: number | null,
    velocity = 100,
    options: PlayHitOptions = {},
  ): boolean {
    const now = ctx.currentTime;
    const isImmediate = when == null;
    const mainWhen = isImmediate ? now : when;
    const vel = clampVelocity(velocity);
    const gainScale = clampPositive(options.gainScale, 1);
    const isPreview = Boolean(options.isPreview);

    if (this.mode === "acoustic" && (this.decodedCtx !== ctx || !this.loadPromise)) {
      void this.preload(ctx);
    }

    if (options.flam) {
      const plan = computeFlamPlan(mainWhen, vel, now, isImmediate);
      const graceOk = this.playSingleStrike(ctx, voice, plan.graceWhen, plan.graceFallbackVelocity, {
        layerOverride: plan.graceLayer,
        gainOverride: plan.graceGain * gainScale,
        gainScale,
        isPreview,
        microVariation: options.microVariation,
        trackRepeat: false,
        destination: options.destination,
      });
      const mainOk = this.playSingleStrike(ctx, voice, plan.mainWhen, vel, {
        layerOverride: plan.mainLayer,
        gainOverride: plan.mainGain * gainScale,
        gainScale,
        isPreview,
        microVariation: options.microVariation,
        trackRepeat: true,
        destination: options.destination,
      });
      return graceOk || mainOk;
    }

    return this.playSingleStrike(ctx, voice, mainWhen, vel, {
      gainScale,
      isPreview,
      microVariation: options.microVariation,
      trackRepeat: true,
      destination: options.destination,
    });
  }

  /** Apply a fast click-free exponential fade-out (~30 ms) to any ringing acoustic `hihat_open`. */
  chokeOpenHiHat(when: number): void {
    if (this.activeOpenHats.length === 0) return;
    const fadeEnd = when + HIHAT_CHOKE_FADE_SEC;
    const remaining: ActiveOpenHat[] = [];

    for (const entry of this.activeOpenHats) {
      if (entry.endTime <= when) continue;
      if (entry.startTime <= when && (entry.chokedAt === null || entry.chokedAt > when)) {
        try {
          entry.gain.gain.cancelScheduledValues(when);
          entry.gain.gain.setValueAtTime(Math.max(0.0001, entry.peakGain), when);
          entry.gain.gain.exponentialRampToValueAtTime(0.0001, fadeEnd);
        } catch {
          /* already finished */
        }
        try {
          entry.source.stop(fadeEnd + 0.005);
        } catch {
          /* already stopped */
        }
        entry.chokedAt = when;
        entry.endTime = fadeEnd + 0.005;
      }
      if (entry.endTime > when) remaining.push(entry);
    }

    this.activeOpenHats = remaining;
  }

  /** Disconnect master FX nodes and clear tracked voices/buffers cleanly. */
  dispose(): void {
    this.loadGeneration += 1;
    this.bus.dispose();
    this.decodedCtx = null;
    this.decodedVoices.clear();
    this.loadPromise = null;
    this.activeOpenHats = [];
    this.roundRobin.reset();
    this.lastPreviewVoice = null;
    this.lastPreviewTime = Number.NEGATIVE_INFINITY;
  }

  private playSingleStrike(
    ctx: AudioContext,
    voice: PieceId,
    when: number,
    velocity: number,
    params: SingleStrikeParams,
  ): boolean {
    if (voice === "hihat_closed" || voice === "hihat_pedal") {
      this.chokeOpenHiHat(when);
      this.onChokeOpenHat?.(when);
    }

    if (this.mode === "acoustic" && this.decodedCtx === ctx) {
      const resolved = this.resolveSamplePool(voice, params.layerOverride ?? selectVelocityLayer(velocity));
      if (resolved) {
        return this.triggerSample(ctx, voice, when, velocity, resolved, params);
      }
    }

    if (params.isPreview && params.trackRepeat) {
      this.lastPreviewVoice = voice;
      this.lastPreviewTime = when;
    }

    if (this.fallback) {
      return params.destination !== undefined
        ? this.fallback(voice, when, velocity, params.gainScale, params.destination)
        : this.fallback(voice, when, velocity, params.gainScale);
    }
    return false;
  }

  private resolveSamplePool(
    voice: PieceId,
    requestedLayer: DrumVelocityLayer,
  ): { layer: DrumVelocityLayer; samples: readonly DecodedSample[]; emulatedSoft: boolean } | null {
    const kit = this.decodedVoices.get(voice);
    if (!kit) return null;

    for (const candidate of LAYER_FALLBACK_ORDER[requestedLayer]) {
      const samples = kit.layers[candidate];
      if (samples.length > 0) {
        return {
          layer: candidate,
          samples,
          emulatedSoft: requestedLayer === "soft" && candidate !== "soft",
        };
      }
    }
    return null;
  }

  private triggerSample(
    ctx: AudioContext,
    voice: PieceId,
    when: number,
    velocity: number,
    resolved: { layer: DrumVelocityLayer; samples: readonly DecodedSample[]; emulatedSoft: boolean },
    params: SingleStrikeParams,
  ): boolean {
    const idx = this.roundRobin.next(`${voice}:${resolved.layer}`, resolved.samples.length);
    const sample = resolved.samples[idx];
    if (!sample) return false;

    const allowVariation = params.microVariation ?? this.microVariationEnabled;
    const isConsecutiveRepeat =
      params.isPreview &&
      params.trackRepeat &&
      this.lastPreviewVoice === voice &&
      when >= this.lastPreviewTime &&
      when - this.lastPreviewTime <= PREVIEW_REPEAT_WINDOW_SEC;

    let detuneCents = 0;
    let gainFactor = 1;
    if (allowVariation && isConsecutiveRepeat) {
      const variation = computeMicroVariation(this.random);
      detuneCents = variation.detuneCents;
      gainFactor = variation.gainFactor;
    }

    if (params.isPreview && params.trackRepeat) {
      this.lastPreviewVoice = voice;
      this.lastPreviewTime = when;
    }

    const baseGain = params.gainOverride ?? computeVelocityGain(velocity) * params.gainScale;
    const peakGain = Math.max(0.0001, baseGain * sample.gain * gainFactor);

    const targetInput = params.destination ?? this.bus.ensure(ctx);
    const source = ctx.createBufferSource();
    source.buffer = sample.buffer;
    if (detuneCents !== 0 && source.detune) {
      if (typeof source.detune.setValueAtTime === "function") {
        source.detune.setValueAtTime(detuneCents, when);
      } else {
        source.detune.value = detuneCents;
      }
    }

    const voiceGain = ctx.createGain();
    if (typeof voiceGain.gain.setValueAtTime === "function") {
      voiceGain.gain.setValueAtTime(peakGain, when);
    } else {
      voiceGain.gain.value = peakGain;
    }

    // Subtle low-pass filter simulates softer/ghost notes when a voice lacks dedicated soft samples
    if (resolved.emulatedSoft && typeof ctx.createBiquadFilter === "function") {
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      const cutoff = computeSoftLowpassHz(velocity);
      if (typeof filter.frequency.setValueAtTime === "function") {
        filter.frequency.setValueAtTime(cutoff, when);
      } else {
        filter.frequency.value = cutoff;
      }
      if (filter.Q && typeof filter.Q.setValueAtTime === "function") {
        filter.Q.setValueAtTime(0.7, when);
      }
      source.connect(filter);
      filter.connect(voiceGain);
    } else {
      source.connect(voiceGain);
    }

    voiceGain.connect(targetInput);

    const safeOffset = clampSampleOffset(sample.startOffsetSec, sample.buffer.duration);
    source.start(when, safeOffset);

    if (voice === "hihat_open") {
      const remainingDur = Math.max(0.05, sample.buffer.duration - safeOffset);
      this.activeOpenHats = this.activeOpenHats.filter((entry) => entry.endTime > when);
      this.activeOpenHats.push({
        source,
        gain: voiceGain,
        startTime: when,
        endTime: when + remainingDur,
        peakGain,
        chokedAt: null,
      });
    }

    return true;
  }

  private async loadIntoContext(ctx: AudioContext, generation: number): Promise<boolean> {
    if (!this.fetchImpl) return false;
    const manifest = await this.assetCache.fetchManifest(this.manifestUrl, this.fetchImpl);
    if (!manifest || generation !== this.loadGeneration || this.decodedCtx !== ctx) {
      return false;
    }

    const decodedFileCache = new Map<string, Promise<AudioBuffer | null>>();
    const decodeOnce = (url: string): Promise<AudioBuffer | null> => {
      const cached = decodedFileCache.get(url);
      if (cached) return cached;
      const promise = this.fetchAndDecodeAudio(ctx, url);
      decodedFileCache.set(url, promise);
      return promise;
    };

    let loadedAny = false;
    const voiceEntries = Object.entries(manifest.voices) as Array<[PieceId, NormalizedVoiceManifest]>;

    await Promise.all(
      voiceEntries.map(async ([voiceId, voiceManifest]) => {
        const layers: Record<DrumVelocityLayer, DecodedSample[]> = {
          soft: [],
          normal: [],
          accent: [],
        };

        await Promise.all(
          DRUM_VELOCITY_LAYERS.map(async (layerName) => {
            const descriptors = voiceManifest.layers[layerName];
            const results = await Promise.all(
              descriptors.map((desc) =>
                this.decodeDescriptor(desc, voiceManifest, manifest, decodeOnce),
              ),
            );
            for (const decoded of results) {
              if (decoded) layers[layerName].push(decoded);
            }
          }),
        );

        if (generation !== this.loadGeneration || this.decodedCtx !== ctx) return;
        if (layers.soft.length > 0 || layers.normal.length > 0 || layers.accent.length > 0) {
          this.decodedVoices.set(voiceId, { layers });
          loadedAny = true;
        }
      }),
    );

    return loadedAny;
  }

  private async decodeDescriptor(
    desc: SampleFileDescriptor,
    voiceManifest: NormalizedVoiceManifest,
    manifest: NormalizedSampleManifest,
    decodeOnce: (url: string) => Promise<AudioBuffer | null>,
  ): Promise<DecodedSample | null> {
    const fileUrl = resolveSampleFileUrl(this.manifestUrl, desc.file);
    if (!fileUrl) return null;
    const buffer = await decodeOnce(fileUrl);
    if (!buffer) return null;

    const startOffsetSec =
      desc.startOffsetSec !== undefined
        ? clampSampleOffset(desc.startOffsetSec, buffer.duration)
        : voiceManifest.trimLeadingSilence
          ? findLeadingSilenceOffsetSec(buffer, {
              threshold: manifest.silenceThreshold,
              maxTrimSec: manifest.maxTrimSec,
            })
          : 0;

    return {
      file: desc.file,
      buffer,
      startOffsetSec,
      gain: desc.gain,
    };
  }

  private async fetchAndDecodeAudio(ctx: AudioContext, fileUrl: string): Promise<AudioBuffer | null> {
    if (!this.fetchImpl) return null;
    const bytes = await this.assetCache.fetchAudioBytes(fileUrl, this.fetchImpl);
    if (!bytes) return null;
    try {
      // Slice before decodeAudioData so the cached ArrayBuffer is never detached for other AudioContexts
      const buffer = await ctx.decodeAudioData(bytes.slice(0));
      if (!buffer || !(buffer.length > 0) || !(buffer.numberOfChannels > 0)) return null;
      return buffer;
    } catch {
      return null;
    }
  }
}

function clampSampleOffset(offsetSec: number, durationSec: number): number {
  if (!Number.isFinite(offsetSec) || offsetSec <= 0) return 0;
  if (!Number.isFinite(durationSec) || durationSec <= 0.002) return 0;
  return Math.min(offsetSec, durationSec - 0.001);
}

function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(0.999999999, value));
}

function clampPositive(value: number | undefined, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.max(0, value);
}
