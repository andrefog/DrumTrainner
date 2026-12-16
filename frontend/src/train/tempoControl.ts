import { clampSpeed, effectiveBpm } from "./speed";

export const TEMPO_STEP = 5;
export const TEMPO_PERCENTS = [50, 75, 100] as const;
export type TempoPercent = (typeof TEMPO_PERCENTS)[number];

const BPM_MIN = 40;
const BPM_MAX = 320;

export function tempoBounds(baseBpm: number, hasAudio: boolean): { min: number; max: number } {
  if (!hasAudio) return { min: BPM_MIN, max: BPM_MAX };
  const base = Math.max(1, Math.round(baseBpm));
  return { min: Math.max(1, Math.round(base * 0.5)), max: base };
}

/** One number for the drummer: the chart BPM, or that BPM after the speed rate. */
export function feltBpm(baseBpm: number, rate: number, hasAudio: boolean, freeBpm: number): number {
  if (hasAudio) return Math.max(1, Math.round(effectiveBpm(baseBpm, rate)));
  return clampFree(freeBpm);
}

export function tempoFromFelt(baseBpm: number, felt: number, hasAudio: boolean): { bpm: number; rate: number } {
  if (!hasAudio) return { bpm: clampFree(felt), rate: 1 };
  const base = Math.max(1, baseBpm);
  return { bpm: base, rate: clampSpeed(felt / base) };
}

/** Felt tempo after one tap of the stepper. Stays inside the same bounds as the old slider. */
export function stepFelt(felt: number, direction: -1 | 1, bounds: { min: number; max: number }): number {
  const current = Number.isFinite(felt) ? Math.round(felt) : bounds.min;
  return Math.min(bounds.max, Math.max(bounds.min, current + direction * TEMPO_STEP));
}

/**
 * 50 / 75 / 100 percent of the song tempo.
 * With audio the rate changes and the chart BPM stays. Without audio the free BPM changes.
 */
export function percentOfSong(songBpm: number, percent: TempoPercent, hasAudio: boolean): { bpm: number; rate: number } {
  const base = Number.isFinite(songBpm) && songBpm > 0 ? songBpm : 120;
  if (hasAudio) return { bpm: base, rate: clampSpeed(percent / 100) };
  return tempoFromFelt(base, Math.round((base * percent) / 100), false);
}

function clampFree(value: number): number {
  if (!Number.isFinite(value)) return 100;
  return Math.min(BPM_MAX, Math.max(BPM_MIN, Math.round(value)));
}
