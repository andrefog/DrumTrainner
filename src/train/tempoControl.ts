import { clampSpeed, effectiveBpm } from "./speed";

export const TEMPO_STEP = 5;

/** Sanitize any user-entered BPM to a positive integer without artificial min/max caps. */
export function sanitizeBpm(value: number, fallback = 100): number {
  if (!Number.isFinite(value) || value < 1) return Math.max(1, Math.round(fallback));
  return Math.max(1, Math.round(value));
}

/** One number for the drummer: the chart BPM, or that BPM after the speed rate. */
export function feltBpm(baseBpm: number, rate: number, hasAudio: boolean, freeBpm: number): number {
  if (hasAudio) return Math.max(1, Math.round(effectiveBpm(baseBpm, rate)));
  return sanitizeBpm(freeBpm);
}

export function tempoFromFelt(baseBpm: number, felt: number, hasAudio: boolean): { bpm: number; rate: number } {
  const base = sanitizeBpm(baseBpm, 120);
  const next = sanitizeBpm(felt, base);
  if (!hasAudio) return { bpm: next, rate: 1 };
  return { bpm: base, rate: clampSpeed(next / base) };
}

/** Felt tempo after one tap of the stepper. No artificial min or max limits (only >= 1 BPM). */
export function stepFelt(felt: number, direction: -1 | 1): number {
  const current = sanitizeBpm(felt, 100);
  return Math.max(1, current + direction * TEMPO_STEP);
}

/** Reset back to the song's original BPM (rate 1). */
export function originalTempo(songBpm: number, hasAudio: boolean): { bpm: number; rate: number } {
  const base = sanitizeBpm(songBpm, 120);
  return { bpm: base, rate: hasAudio ? 1 : 1 };
}

/** Quick real-BPM shortcuts derived from the original tempo (no percentages). */
export function bpmPresets(songBpm: number): number[] {
  const base = sanitizeBpm(songBpm, 120);
  const raw = [Math.round(base * 0.5), Math.round(base * 0.75), Math.round(base * 1.25)];
  const unique: number[] = [];
  for (const candidate of raw) {
    if (candidate >= 1 && candidate !== base && !unique.includes(candidate)) {
      unique.push(candidate);
    }
  }
  return unique;
}
