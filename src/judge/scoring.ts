import { computeTimingStats } from "../engine/consistency";
import type { Judgment } from "../types/score";
import {
  classifyHitDelta,
  DEFAULT_HIT_WINDOW_PRESET,
  type HitWindowPresetId,
} from "./hitWindows";

export type HitClass = Judgment;

export const TIMING_WINDOW = 8;
export const TIMING_DEADZONE_MS = 12;

export type TimingLabel = "Correndo" | "Atrasando" | "No tempo";
export type TendencyLabel = "adiantado" | "atrasado" | "no tempo";

export type SessionSummary = {
  score: number;
  accuracy: number;
  perfect: number;
  good: number;
  poor?: number;
  miss: number;
  maxCombo: number;
  averageMs: number;
  tendency: TendencyLabel;
  /** Timing stability (standard deviation in ms) across all matched hits in the session. */
  jitterMs?: number;
  /** Raw timing deltas (ms) for all matched hits (`perfect`, `good`, `poor`) in the session. */
  hitDeltasMs?: readonly number[];
};

/** Real-time delta. Negative means the hit landed before the note (rushing). */
export function hitDeltaMs(expectedAc: number, hitAc: number): number {
  return (hitAc - expectedAc) * 1000;
}

/**
 * Unified hit classifier delegating to `hitWindows.ts`:
 * Adulto: Perfeito ≤ ±45 ms, Bom ≤ ±100 ms, Ruim ≤ ±160 ms, Errou > ±160 ms.
 * Infantil: Perfeito ≤ ±70 ms, Bom ≤ ±135 ms, Ruim ≤ ±210 ms, Errou > ±210 ms.
 */
export function classifyDelta(
  deltaMs: number,
  preset: HitWindowPresetId = DEFAULT_HIT_WINDOW_PRESET,
): HitClass {
  return classifyHitDelta(deltaMs, preset);
}

export function rememberTiming(samples: readonly number[], deltaMs: number, window = TIMING_WINDOW): number[] {
  const kept = samples.length >= window ? samples.slice(samples.length - window + 1) : samples.slice();
  kept.push(deltaMs);
  return kept;
}

export function averageTiming(samples: readonly number[]): number {
  if (!samples.length) return 0;
  const sum = samples.reduce((total, sample) => total + sample, 0);
  return Math.round(sum / samples.length);
}

export function timingGauge(averageMs: number): number {
  if (!Number.isFinite(averageMs)) return 0;
  return Math.max(-1, Math.min(1, averageMs / 80));
}

export function liveTimingLabel(averageMs: number): TimingLabel {
  if (Math.abs(averageMs) < TIMING_DEADZONE_MS) return "No tempo";
  return averageMs < 0 ? "Correndo" : "Atrasando";
}

export function tendencyLabel(averageMs: number): TendencyLabel {
  if (Math.abs(averageMs) < TIMING_DEADZONE_MS) return "no tempo";
  return averageMs < 0 ? "adiantado" : "atrasado";
}

/** Beat search window so a real-time hit window still finds the note at the current speed. */
export function windowBeats(ms: number, beatSec: number, rate: number): number {
  if (!(beatSec > 0)) return 0;
  const fileSec = (ms / 1000) * (rate > 0 ? rate : 1);
  return (fileSec / beatSec) * 1.05;
}

export class Scoreboard {
  combo = 0;
  maxCombo = 0;
  score = 0;
  perfect = 0;
  good = 0;
  poor = 0;
  miss = 0;
  samples: number[] = [];
  allHitDeltasMs: number[] = [];

  reset() {
    this.combo = 0;
    this.maxCombo = 0;
    this.score = 0;
    this.perfect = 0;
    this.good = 0;
    this.poor = 0;
    this.miss = 0;
    this.samples = [];
    this.allHitDeltasMs = [];
  }

  multiplier(): number {
    if (this.combo >= 30) return 4;
    if (this.combo >= 20) return 3;
    if (this.combo >= 10) return 2;
    return 1;
  }

  accuracy(): number {
    const total = this.perfect + this.good + this.poor + this.miss;
    if (!total) return 100;
    return Math.round((100 * (this.perfect + this.good * 0.5 + this.poor * 0.25)) / total);
  }

  register(kind: "perfect" | "good" | "poor", deltaMs: number) {
    if (kind === "perfect") this.perfect += 1;
    else if (kind === "good") this.good += 1;
    else this.poor += 1;
    this.combo += 1;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    const basePoints = kind === "perfect" ? 100 : kind === "good" ? 50 : 25;
    this.score += basePoints * this.multiplier();
    this.samples = rememberTiming(this.samples, deltaMs);
    if (Number.isFinite(deltaMs)) {
      this.allHitDeltasMs.push(deltaMs);
    }
  }

  markMiss() {
    this.miss += 1;
    this.combo = 0;
  }

  averageMs(): number {
    return averageTiming(this.samples);
  }

  summary(): SessionSummary {
    const timing = computeTimingStats(this.allHitDeltasMs);
    const averageMs = timing.sampleCount > 0 ? timing.avgOffsetMs : this.averageMs();
    return {
      score: this.score,
      accuracy: this.accuracy(),
      perfect: this.perfect,
      good: this.good,
      poor: this.poor,
      miss: this.miss,
      maxCombo: this.maxCombo,
      averageMs,
      tendency: tendencyLabel(averageMs),
      jitterMs: timing.jitterMs,
      hitDeltasMs: [...this.allHitDeltasMs],
    };
  }
}
