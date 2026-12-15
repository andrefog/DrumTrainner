import { clampSpeed, effectiveBpm } from "./speed";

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

function clampFree(value: number): number {
  if (!Number.isFinite(value)) return 100;
  return Math.min(BPM_MAX, Math.max(BPM_MIN, Math.round(value)));
}
