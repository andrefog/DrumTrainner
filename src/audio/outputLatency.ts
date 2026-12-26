export type AudioOutputProfileId = "wired" | "bluetooth";

export type AudioOutputLatencyMap = {
  wired: number;
  bluetooth: number;
};

export type AudioOutputMutePadsMap = {
  wired: boolean;
  bluetooth: boolean;
};

export const AUDIO_OUTPUT_PROFILES: readonly AudioOutputProfileId[] = ["wired", "bluetooth"];

export const AUDIO_LATENCY_MIN_MS = -300;
export const AUDIO_LATENCY_MAX_MS = 1000;
export const DEFAULT_WIRED_LATENCY_MS = 0;
export const DEFAULT_BLUETOOTH_LATENCY_MS = 446;

export const CALIBRATION_BPM = 100;
export const CALIBRATION_CLICKS = 8;
export const CALIBRATION_MIN_VALID_SAMPLES = 3;

export const AUDIO_OUTPUT_PROFILE_META: Record<
  AudioOutputProfileId,
  {
    label: string;
    shortBadge: string;
    description: string;
    defaultLatencyMs: number;
    defaultMuteInternalPads: boolean;
  }
> = {
  wired: {
    label: "Cabo P2 / Alto-falante",
    shortBadge: "P2",
    description: "Saída cabeada ou alto-falante integrado (baixa latência).",
    defaultLatencyMs: DEFAULT_WIRED_LATENCY_MS,
    defaultMuteInternalPads: false,
  },
  bluetooth: {
    label: "Bluetooth",
    shortBadge: "BT",
    description: "Caixa ou fone Bluetooth com compensação memorizada à parte.",
    defaultLatencyMs: DEFAULT_BLUETOOTH_LATENCY_MS,
    defaultMuteInternalPads: true,
  },
};

export function clampOutputLatencyMs(value: unknown, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.round(Math.min(AUDIO_LATENCY_MAX_MS, Math.max(AUDIO_LATENCY_MIN_MS, value)));
}

export function formatOutputLatencyMs(ms: number): string {
  const rounded = Math.round(ms);
  return `${rounded} ms`;
}

export function formatOutputProfileBadge(profile: AudioOutputProfileId, latencyMs: number): string {
  const prefix = AUDIO_OUTPUT_PROFILE_META[profile].shortBadge;
  const rounded = Math.round(latencyMs);
  if (profile === "bluetooth") {
    return `${prefix} ~${rounded} ms`;
  }
  return `${prefix} ${rounded} ms`;
}

export type BrowserAudioLatencyInfo = {
  supported: boolean;
  outputMs: number | null;
  baseMs: number | null;
  totalMs: number | null;
};

/**
 * Reads informational `outputLatency + baseLatency` reported by Web Audio when available.
 * Never used as the primary compensation source because Bluetooth stacks rarely report true delay.
 */
export function readBrowserReportedLatency(ctx: AudioContext | null): BrowserAudioLatencyInfo {
  if (!ctx) {
    return { supported: false, outputMs: null, baseMs: null, totalMs: null };
  }
  const rawOutput = (ctx as AudioContext & { outputLatency?: number }).outputLatency;
  const rawBase = (ctx as AudioContext & { baseLatency?: number }).baseLatency;
  const hasOutput = typeof rawOutput === "number" && Number.isFinite(rawOutput) && rawOutput >= 0;
  const hasBase = typeof rawBase === "number" && Number.isFinite(rawBase) && rawBase >= 0;
  if (!hasOutput && !hasBase) {
    return { supported: false, outputMs: null, baseMs: null, totalMs: null };
  }
  const outputMs = hasOutput ? Math.round(rawOutput * 1000) : null;
  const baseMs = hasBase ? Math.round(rawBase * 1000) : null;
  const totalMs = Math.round(((hasOutput ? rawOutput : 0) + (hasBase ? rawBase : 0)) * 1000);
  return { supported: true, outputMs, baseMs, totalMs };
}

export type LatencyCalibrationResult = {
  /** All matched deltas in ms (`(tapTime - clickTime) * 1000`). */
  rawSamplesMs: readonly number[];
  /** Samples retained after outlier rejection. */
  keptSamplesMs: readonly number[];
  /** Rejected outlier deltas in ms. */
  discardedSamplesMs: readonly number[];
  /** Suggested profile compensation in ms, or null if not enough valid taps. */
  suggestedMs: number | null;
  /** Spread (standard deviation in ms) of kept samples for user confidence. */
  spreadMs: number | null;
};

/**
 * Generates `count` Web Audio click timestamps at `bpm` starting at `firstClickSec`.
 */
export function buildCalibrationClickTimes(
  firstClickSec: number,
  bpm = CALIBRATION_BPM,
  count = CALIBRATION_CLICKS,
): number[] {
  const safeBpm = Math.max(40, Math.min(200, bpm));
  const intervalSec = 60 / safeBpm;
  const clicks: number[] = [];
  for (let i = 0; i < count; i++) {
    clicks.push(firstClickSec + i * intervalSec);
  }
  return clicks;
}

/**
 * Matches a single user tap timestamp (`tapSec` in AudioContext time) to the best click in
 * `clickTimesSec` and returns the measured output latency delta `(tapSec - clickSec) * 1000`.
 *
 * Accepts a wide positive range (`-250 ms` to `+950 ms`) centered around `referenceLatencyMs`
 * so both wired (`~0 ms`) and Bluetooth (`~200–750 ms`) devices match the right click cleanly.
 */
export function matchCalibrationTapDeltaMs(
  tapSec: number,
  clickTimesSec: readonly number[],
  referenceLatencyMs = 0,
): { clickIndex: number; deltaMs: number } | null {
  if (!Number.isFinite(tapSec) || clickTimesSec.length === 0) return null;
  const refSec = clampOutputLatencyMs(referenceLatencyMs, 0) / 1000;
  let bestIdx = -1;
  let bestDistance = Number.POSITIVE_INFINITY;
  let bestDeltaMs = 0;

  for (let i = 0; i < clickTimesSec.length; i++) {
    const clickSec = clickTimesSec[i];
    const deltaMs = (tapSec - clickSec) * 1000;
    if (deltaMs < AUDIO_LATENCY_MIN_MS || deltaMs > AUDIO_LATENCY_MAX_MS) continue;
    const distance = Math.abs(tapSec - (clickSec + refSec));
    if (distance < bestDistance) {
      bestDistance = distance;
      bestIdx = i;
      bestDeltaMs = deltaMs;
    }
  }

  if (bestIdx < 0) return null;
  return { clickIndex: bestIdx, deltaMs: Math.round(bestDeltaMs) };
}

/**
 * Computes a clean average latency from measured tap deltas after discarding outliers
 * via Median Absolute Deviation (MAD) with a sensible minimum tolerance floor.
 */
export function summarizeCalibrationSamples(samplesMs: readonly number[]): LatencyCalibrationResult {
  const valid = samplesMs
    .filter((value) => Number.isFinite(value))
    .map((value) => clampOutputLatencyMs(value, 0));

  if (valid.length === 0) {
    return {
      rawSamplesMs: [],
      keptSamplesMs: [],
      discardedSamplesMs: [],
      suggestedMs: null,
      spreadMs: null,
    };
  }

  const sorted = [...valid].sort((a, b) => a - b);
  const med = median(sorted);

  let kept: number[];
  let discarded: number[];

  if (valid.length >= 4) {
    const absDevs = sorted.map((v) => Math.abs(v - med)).sort((a, b) => a - b);
    const mad = median(absDevs);
    // Tolerance floor of 55 ms prevents discarding normal human drumming micro-variance.
    const threshold = Math.max(55, mad * 2.5);
    kept = [];
    discarded = [];
    for (const v of valid) {
      if (Math.abs(v - med) <= threshold) kept.push(v);
      else discarded.push(v);
    }
    // If every value was somehow extreme, fall back to the middle trimmed subset.
    if (kept.length < CALIBRATION_MIN_VALID_SAMPLES) {
      kept = sorted.slice(1, sorted.length - 1);
      discarded = [sorted[0], sorted[sorted.length - 1]];
    }
  } else {
    kept = [...valid];
    discarded = [];
  }

  if (kept.length < CALIBRATION_MIN_VALID_SAMPLES) {
    return {
      rawSamplesMs: valid,
      keptSamplesMs: kept,
      discardedSamplesMs: discarded,
      suggestedMs: null,
      spreadMs: null,
    };
  }

  const mean = kept.reduce((acc, v) => acc + v, 0) / kept.length;
  const variance = kept.reduce((acc, v) => acc + (v - mean) ** 2, 0) / kept.length;
  return {
    rawSamplesMs: valid,
    keptSamplesMs: kept,
    discardedSamplesMs: discarded,
    suggestedMs: clampOutputLatencyMs(Math.round(mean), 0),
    spreadMs: Math.round(Math.sqrt(variance)),
  };
}

/**
 * Returns 0..1 visual pulse intensity for the calibrator at `compensatedNowSec`
 * (`ctx.currentTime - latencyMs / 1000`) against the scheduled `clickTimesSec`.
 */
export function calibrationVisualPulseAt(
  compensatedNowSec: number,
  clickTimesSec: readonly number[],
  pulseDurationSec = 0.18,
): { intensity: number; activeClickIndex: number } {
  let intensity = 0;
  let activeClickIndex = -1;
  for (let i = 0; i < clickTimesSec.length; i++) {
    const dt = compensatedNowSec - clickTimesSec[i];
    if (dt >= 0) activeClickIndex = i;
    if (dt >= -0.025 && dt <= pulseDurationSec) {
      const local = dt < 0 ? 1 + dt / 0.025 : 1 - dt / pulseDurationSec;
      if (local > intensity) intensity = local;
    }
  }
  return { intensity: Math.max(0, Math.min(1, intensity)), activeClickIndex };
}

function median(sorted: readonly number[]): number {
  const n = sorted.length;
  if (n === 0) return 0;
  const mid = Math.floor(n / 2);
  return n % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
