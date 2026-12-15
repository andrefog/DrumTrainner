/** Practice playback rate. 1 is the original tempo; 0.5 is half speed. */

export const SPEED_MIN = 0.5;
export const SPEED_MAX = 1;

export const SPEED_PRESETS = [0.5, 0.65, 0.75, 0.85, 1] as const;

export function clampSpeed(rate: number): number {
  if (!Number.isFinite(rate)) return 1;
  const clamped = Math.min(SPEED_MAX, Math.max(SPEED_MIN, rate));
  return Math.round(clamped * 1000) / 1000;
}

/** BPM the drummer feels after the transport is slowed. */
export function effectiveBpm(bpm: number, rate: number): number {
  return Math.max(1, bpm) * clampSpeed(rate);
}
