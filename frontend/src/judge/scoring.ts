import { GOOD_MS, PERFECT_MS } from "../pieces/mapping";

export type HitClass = "perfect" | "good" | "miss";

export const TIMING_WINDOW = 8;
export const TIMING_DEADZONE_MS = 12;

export type TimingLabel = "Correndo" | "Atrasando" | "No tempo";
export type TendencyLabel = "adiantado" | "atrasado" | "no tempo";

export type SessionSummary = {
  score: number;
  accuracy: number;
  perfect: number;
  good: number;
  miss: number;
  maxCombo: number;
  averageMs: number;
  tendency: TendencyLabel;
};

/** Real-time delta. Negative means the hit landed before the note (rushing). */
export function hitDeltaMs(expectedAc: number, hitAc: number): number {
  return (hitAc - expectedAc) * 1000;
}

/**
 * Perfeito ≤ ±45 ms, Bom ≤ ±100 ms, Erro outside that window.
 * The caller passes milliseconds of AudioContext time, after offset and speed.
 */
export function classifyDelta(deltaMs: number): HitClass {
  if (!Number.isFinite(deltaMs)) return "miss";
  const abs = Math.abs(deltaMs);
  if (abs <= PERFECT_MS) return "perfect";
  if (abs <= GOOD_MS) return "good";
  return "miss";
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
  miss = 0;
  samples: number[] = [];

  reset() {
    this.combo = 0;
    this.maxCombo = 0;
    this.score = 0;
    this.perfect = 0;
    this.good = 0;
    this.miss = 0;
    this.samples = [];
  }

  multiplier(): number {
    if (this.combo >= 30) return 4;
    if (this.combo >= 20) return 3;
    if (this.combo >= 10) return 2;
    return 1;
  }

  accuracy(): number {
    const total = this.perfect + this.good + this.miss;
    if (!total) return 100;
    return Math.round((100 * (this.perfect + this.good * 0.5)) / total);
  }

  register(kind: "perfect" | "good", deltaMs: number) {
    if (kind === "perfect") this.perfect += 1;
    else this.good += 1;
    this.combo += 1;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    this.score += (kind === "perfect" ? 100 : 50) * this.multiplier();
    this.samples = rememberTiming(this.samples, deltaMs);
  }

  markMiss() {
    this.miss += 1;
    this.combo = 0;
  }

  averageMs(): number {
    return averageTiming(this.samples);
  }

  summary(): SessionSummary {
    const averageMs = this.averageMs();
    return {
      score: this.score,
      accuracy: this.accuracy(),
      perfect: this.perfect,
      good: this.good,
      miss: this.miss,
      maxCombo: this.maxCombo,
      averageMs,
      tendency: tendencyLabel(averageMs),
    };
  }
}
