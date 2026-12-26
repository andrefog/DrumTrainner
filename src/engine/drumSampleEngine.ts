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
  DEFAULT_MAX_SAMPLE_FETCH_ATTEMPTS,
  DEFAULT_SAMPLE_RETRY_DELAYS_MS,
  DRUM_LAYER_LOAD_PRIORITY,
  DRUM_VELOCITY_LAYERS,
  DRUM_VOICE_LOAD_PRIORITY,
  SHARED_SAMPLE_ASSET_CACHE,
  SampleAssetCache,
  defaultMonotonicNowMs,
  findLeadingSilenceOffsetSec,
  isHtmlContentType,
  isNonAudioContentType,
  isSafeRelativeSamplePath,
  looksLikeHtmlPayload,
  normalizeSampleManifest,
  orderManifestVoicesByPriority,
  parseSampleManifestText,
  resolveDefaultManifestUrl,
  resolveSampleFileUrl,
  type AssetCacheState,
  type CanonicalDrumSampleVoice,
  type DrumVelocityLayer,
  type NormalizedSampleManifest,
  type NormalizedVoiceManifest,
  type SampleAssetCacheOptions,
  type SampleFileDescriptor,
} from "./drumSampleManifest";

export {
  CANONICAL_DRUM_SAMPLE_VOICES,
  DEFAULT_ACOUSTIC_MANIFEST_PATH,
  DEFAULT_MAX_SAMPLE_FETCH_ATTEMPTS,
  DEFAULT_ROOM_AMBIENCE,
  DEFAULT_SAMPLE_RETRY_DELAYS_MS,
  DRUM_LAYER_LOAD_PRIORITY,
  DRUM_VELOCITY_LAYERS,
  DRUM_VOICE_LOAD_PRIORITY,
  ROOM_REVERB_DURATION_SEC,
  SHARED_SAMPLE_ASSET_CACHE,
  SampleAssetCache,
  defaultMonotonicNowMs,
  findLeadingSilenceOffsetSec,
  generateRoomImpulseResponse,
  isHtmlContentType,
  isNonAudioContentType,
  isSafeRelativeSamplePath,
  looksLikeHtmlPayload,
  normalizeSampleManifest,
  orderManifestVoicesByPriority,
  parseSampleManifestText,
  resolveDefaultManifestUrl,
  resolveSampleFileUrl,
};
export type {
  AssetCacheState,
  CanonicalDrumSampleVoice,
  DrumVelocityLayer,
  NormalizedSampleManifest,
  NormalizedVoiceManifest,
  SampleAssetCacheOptions,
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
  /** Optional master output destination provider (e.g. `AudioClock.outputNode()`). */
  outputNode?: () => AudioNode;
  /** Monotonic clock in milliseconds (defaults to `performance.now()`). */
  nowMs?: () => number;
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

const MAX_CONCURRENT_FILES_PER_VOICE = 2;
const MAX_DECODE_ATTEMPTS = 2;
const DECODE_RETRY_DELAY_MS = 4_000;

type DecodeFailureState = {
  readonly failures: number;
  readonly nextRetryAtMs: number;
  readonly exhausted: boolean;
};

type VoiceSlotTable = Record<DrumVelocityLayer, Array<DecodedSample | null>>;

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
  private readonly nowMs: () => number;
  private readonly outputNode: (() => AudioNode) | null;
  private readonly assetCache: SampleAssetCache;
  private readonly bus: DrumMasterBus;
  private readonly roundRobin: RoundRobinPicker;

  private mode: DrumKitSoundMode;
  private microVariationEnabled: boolean;
  private decodedCtx: AudioContext | null = null;
  private decodedVoices = new Map<PieceId, DecodedVoiceKit>();
  private decodedSlots = new Map<PieceId, VoiceSlotTable>();
  private decodedBuffers = new Map<string, AudioBuffer>();
  private decodeInFlight = new Map<string, Promise<AudioBuffer | null>>();
  private decodeFailures = new Map<string, DecodeFailureState>();
  private inFlightPreload: Promise<boolean> | null = null;
  private inFlightPrefetch: Promise<boolean> | null = null;
  private fullyLoaded = false;
  private nextRetryAtMs = 0;
  private seenCacheResetGen = -1;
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
    this.nowMs = options.nowMs ?? defaultMonotonicNowMs;
    this.outputNode = options.outputNode ?? null;
    // Isolate test/custom fetchers automatically unless a cache is explicitly passed
    this.assetCache =
      options.assetCache ??
      (options.fetchImpl ? new SampleAssetCache({ nowMs: this.nowMs }) : SHARED_SAMPLE_ASSET_CACHE);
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
    return this.bus.ensure(ctx, this.outputNode?.());
  }

  /**
   * Prefetch manifest JSON and raw WAV ArrayBuffers into `SampleAssetCache`
   * in priority order without creating or touching an `AudioContext`
   * (non-blocking and safe under browser autoplay policies).
   */
  prefetch(): Promise<boolean> {
    if (this.mode !== "acoustic" || !this.fetchImpl) {
      return Promise.resolve(false);
    }
    if (this.fullyLoaded) {
      return Promise.resolve(true);
    }
    if (this.inFlightPrefetch) {
      return this.inFlightPrefetch;
    }

    const task = this.prefetchAssets()
      .catch(() => false)
      .finally(() => {
        if (this.inFlightPrefetch === task) this.inFlightPrefetch = null;
      });
    this.inFlightPrefetch = task;
    return task;
  }

  /**
   * Lazily load and decode the manifest and missing sample files for `ctx`
   * in priority order (`kick`, `snare`, `hihat_closed` first). Already-loaded
   * assets stay cached; transient failures are retried with monotonic backoff
   * without a page reload while permanently missing files never cause retry storms.
   */
  preload(ctx: AudioContext): Promise<boolean> {
    if (this.decodedCtx !== ctx) {
      this.resetDecodedContext(ctx);
    }

    if (this.fullyLoaded) {
      return Promise.resolve(true);
    }

    if (this.inFlightPreload) {
      return this.inFlightPreload;
    }

    if (!this.fetchImpl) {
      this.nextRetryAtMs = Number.POSITIVE_INFINITY;
      return Promise.resolve(false);
    }

    if (!this.hasRetryableWork()) {
      return Promise.resolve(this.hasAnyLoadedVoice());
    }

    const generation = this.loadGeneration;
    const task = this.loadIntoContext(ctx, generation)
      .catch(() => this.hasAnyLoadedVoice())
      .finally(() => {
        if (this.inFlightPreload === task) this.inFlightPreload = null;
      });
    this.inFlightPreload = task;
    return task;
  }

  /** Clear failed/exhausted entries when network connectivity returns and resume loading missing assets. */
  notifyOnline(): void {
    this.assetCache.resetFailed();
    this.decodeFailures.clear();
    this.nextRetryAtMs = 0;
    this.seenCacheResetGen = -1;
    if (this.mode !== "acoustic" || this.fullyLoaded) return;
    if (this.decodedCtx) {
      void this.preload(this.decodedCtx);
    } else {
      void this.prefetch();
    }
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

    if (
      this.mode === "acoustic" &&
      (this.decodedCtx !== ctx || (!this.fullyLoaded && !this.inFlightPreload && this.hasRetryableWork()))
    ) {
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
    this.decodedSlots.clear();
    this.decodedBuffers.clear();
    this.decodeInFlight.clear();
    this.decodeFailures.clear();
    this.inFlightPreload = null;
    this.inFlightPrefetch = null;
    this.fullyLoaded = false;
    this.nextRetryAtMs = 0;
    this.seenCacheResetGen = -1;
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

    const targetInput = params.destination ?? this.bus.ensure(ctx, this.outputNode?.());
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

  private resetDecodedContext(ctx: AudioContext): void {
    this.decodedCtx = ctx;
    this.decodedVoices.clear();
    this.decodedSlots.clear();
    this.decodedBuffers.clear();
    this.decodeInFlight.clear();
    this.decodeFailures.clear();
    this.inFlightPreload = null;
    this.fullyLoaded = false;
    this.nextRetryAtMs = 0;
    this.seenCacheResetGen = -1;
    this.activeOpenHats = [];
    this.loadGeneration += 1;
  }

  private hasAnyLoadedVoice(): boolean {
    return this.decodedVoices.size > 0;
  }

  private hasRetryableWork(): boolean {
    if (this.fullyLoaded) return false;
    if (this.seenCacheResetGen !== this.assetCache.getResetGeneration()) return true;
    return this.nowMs() >= this.nextRetryAtMs;
  }

  private async prefetchAssets(): Promise<boolean> {
    if (!this.fetchImpl || this.mode !== "acoustic") return false;
    const manifest = await this.assetCache.fetchManifest(this.manifestUrl, this.fetchImpl);
    if (!manifest || this.mode !== "acoustic") return false;

    let fetchedAny = false;
    const orderedVoices = orderManifestVoicesByPriority(manifest);
    const seenUrls = new Set<string>();

    for (const [, voiceManifest] of orderedVoices) {
      if (this.mode !== "acoustic") return fetchedAny;
      const urls: string[] = [];
      for (const layerName of DRUM_LAYER_LOAD_PRIORITY) {
        for (const desc of voiceManifest.layers[layerName]) {
          const url = resolveSampleFileUrl(this.manifestUrl, desc.file);
          if (url && !seenUrls.has(url)) {
            seenUrls.add(url);
            urls.push(url);
          }
        }
      }

      await runBounded(urls, MAX_CONCURRENT_FILES_PER_VOICE, async (url) => {
        if (this.mode !== "acoustic" || !this.fetchImpl) return;
        const bytes = await this.assetCache.fetchAudioBytes(url, this.fetchImpl);
        if (bytes) fetchedAny = true;
      });
    }

    return fetchedAny;
  }

  private async loadIntoContext(ctx: AudioContext, generation: number): Promise<boolean> {
    if (!this.fetchImpl) return false;
    const manifest = await this.assetCache.fetchManifest(this.manifestUrl, this.fetchImpl);
    if (generation !== this.loadGeneration || this.decodedCtx !== ctx) {
      return false;
    }
    if (!manifest) {
      this.recomputeLoadState(null);
      return this.hasAnyLoadedVoice();
    }

    const orderedVoices = orderManifestVoicesByPriority(manifest);

    for (const [voiceId, voiceManifest] of orderedVoices) {
      if (generation !== this.loadGeneration || this.decodedCtx !== ctx) return false;

      let slots = this.decodedSlots.get(voiceId);
      if (!slots) {
        slots = {
          soft: new Array<DecodedSample | null>(voiceManifest.layers.soft.length).fill(null),
          normal: new Array<DecodedSample | null>(voiceManifest.layers.normal.length).fill(null),
          accent: new Array<DecodedSample | null>(voiceManifest.layers.accent.length).fill(null),
        };
        this.decodedSlots.set(voiceId, slots);
      }

      const missingTasks: Array<{
        readonly layerName: DrumVelocityLayer;
        readonly index: number;
        readonly desc: SampleFileDescriptor;
      }> = [];

      for (const layerName of DRUM_LAYER_LOAD_PRIORITY) {
        const descriptors = voiceManifest.layers[layerName];
        const layerSlots = slots[layerName];
        for (let i = 0; i < descriptors.length; i++) {
          if (layerSlots[i] !== null) continue;
          missingTasks.push({ layerName, index: i, desc: descriptors[i] });
        }
      }

      if (missingTasks.length === 0) continue;

      const voiceSlots = slots;
      await runBounded(missingTasks, MAX_CONCURRENT_FILES_PER_VOICE, async (item) => {
        if (generation !== this.loadGeneration || this.decodedCtx !== ctx) return;
        const decoded = await this.decodeDescriptor(ctx, item.desc, voiceManifest, manifest, generation);
        if (!decoded || generation !== this.loadGeneration || this.decodedCtx !== ctx) return;
        voiceSlots[item.layerName][item.index] = decoded;
        this.publishVoiceFromSlots(voiceId, voiceSlots);
      });
    }

    if (generation !== this.loadGeneration || this.decodedCtx !== ctx) return false;
    this.recomputeLoadState(manifest);
    return this.hasAnyLoadedVoice();
  }

  private publishVoiceFromSlots(voiceId: PieceId, slots: VoiceSlotTable): void {
    const soft = compactSlots(slots.soft);
    const normal = compactSlots(slots.normal);
    const accent = compactSlots(slots.accent);
    if (soft.length > 0 || normal.length > 0 || accent.length > 0) {
      this.decodedVoices.set(voiceId, {
        layers: { soft, normal, accent },
      });
    }
  }

  private recomputeLoadState(manifest: NormalizedSampleManifest | null): void {
    this.seenCacheResetGen = this.assetCache.getResetGeneration();
    if (!manifest) {
      this.fullyLoaded = false;
      const manifestState = this.assetCache.getManifestState(this.manifestUrl);
      if (manifestState.status === "failed") {
        this.nextRetryAtMs = manifestState.exhausted
          ? Number.POSITIVE_INFINITY
          : manifestState.nextRetryAtMs;
      } else {
        this.nextRetryAtMs = 0;
      }
      return;
    }

    let allLoaded = true;
    let earliestRetry = Number.POSITIVE_INFINITY;

    for (const [voiceId, voiceManifest] of orderManifestVoicesByPriority(manifest)) {
      const slots = this.decodedSlots.get(voiceId);
      for (const layerName of DRUM_VELOCITY_LAYERS) {
        const descriptors = voiceManifest.layers[layerName];
        for (let i = 0; i < descriptors.length; i++) {
          if (slots && slots[layerName][i] !== null) continue;
          const fileUrl = resolveSampleFileUrl(this.manifestUrl, descriptors[i].file);
          if (!fileUrl) continue;

          allLoaded = false;
          if (this.decodedBuffers.has(fileUrl)) {
            earliestRetry = 0;
            continue;
          }

          const decodeFailure = this.decodeFailures.get(fileUrl);
          if (decodeFailure) {
            if (!decodeFailure.exhausted) {
              earliestRetry = Math.min(earliestRetry, decodeFailure.nextRetryAtMs);
            }
            continue;
          }

          const assetState = this.assetCache.getAudioBytesState(fileUrl);
          if (assetState.status === "failed") {
            if (!assetState.exhausted) {
              earliestRetry = Math.min(earliestRetry, assetState.nextRetryAtMs);
            }
          } else {
            earliestRetry = 0;
          }
        }
      }
    }

    this.fullyLoaded = allLoaded;
    this.nextRetryAtMs = allLoaded ? Number.POSITIVE_INFINITY : earliestRetry;
  }

  private async decodeDescriptor(
    ctx: AudioContext,
    desc: SampleFileDescriptor,
    voiceManifest: NormalizedVoiceManifest,
    manifest: NormalizedSampleManifest,
    generation: number,
  ): Promise<DecodedSample | null> {
    const fileUrl = resolveSampleFileUrl(this.manifestUrl, desc.file);
    if (!fileUrl) return null;
    const buffer = await this.decodeOnce(ctx, fileUrl, generation);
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

  private decodeOnce(
    ctx: AudioContext,
    fileUrl: string,
    generation: number,
  ): Promise<AudioBuffer | null> {
    const cached = this.decodedBuffers.get(fileUrl);
    if (cached) return Promise.resolve(cached);

    const inflight = this.decodeInFlight.get(fileUrl);
    if (inflight) return inflight;

    const prevFailure = this.decodeFailures.get(fileUrl);
    if (prevFailure && (prevFailure.exhausted || this.nowMs() < prevFailure.nextRetryAtMs)) {
      return Promise.resolve(null);
    }

    const promise = this.fetchAndDecodeAudio(ctx, fileUrl, generation)
      .finally(() => {
        if (this.decodeInFlight.get(fileUrl) === promise) {
          this.decodeInFlight.delete(fileUrl);
        }
      });
    this.decodeInFlight.set(fileUrl, promise);
    return promise;
  }

  private async fetchAndDecodeAudio(
    ctx: AudioContext,
    fileUrl: string,
    generation: number,
  ): Promise<AudioBuffer | null> {
    if (!this.fetchImpl) return null;
    const bytes = await this.assetCache.fetchAudioBytes(fileUrl, this.fetchImpl);
    if (!bytes || generation !== this.loadGeneration || this.decodedCtx !== ctx) return null;

    try {
      // Slice before decodeAudioData so the cached ArrayBuffer is never detached for other AudioContexts
      const buffer = await ctx.decodeAudioData(bytes.slice(0));
      if (generation !== this.loadGeneration || this.decodedCtx !== ctx) return null;
      if (buffer && buffer.length > 0 && buffer.numberOfChannels > 0) {
        this.decodedBuffers.set(fileUrl, buffer);
        this.decodeFailures.delete(fileUrl);
        return buffer;
      }
    } catch {
      /* recorded below */
    }

    if (generation === this.loadGeneration && this.decodedCtx === ctx) {
      const prev = this.decodeFailures.get(fileUrl);
      const failures = (prev?.failures ?? 0) + 1;
      const exhausted = failures >= MAX_DECODE_ATTEMPTS;
      this.decodeFailures.set(fileUrl, {
        failures,
        nextRetryAtMs: exhausted ? Number.POSITIVE_INFINITY : this.nowMs() + DECODE_RETRY_DELAY_MS,
        exhausted,
      });
    }
    return null;
  }
}

function compactSlots(slots: readonly (DecodedSample | null)[]): DecodedSample[] {
  const out: DecodedSample[] = [];
  for (const item of slots) {
    if (item !== null) out.push(item);
  }
  return out;
}

async function runBounded<T>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  if (items.length === 0) return;
  const workerCount = Math.min(Math.max(1, concurrency), items.length);
  let nextIndex = 0;

  const runWorker = async () => {
    while (nextIndex < items.length) {
      const current = items[nextIndex++];
      await worker(current);
    }
  };

  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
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
