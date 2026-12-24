/** Practice playback rate. 1 is the original tempo; any positive finite rate is allowed. */

export const SPEED_PRESETS = [0.5, 0.65, 0.75, 0.85, 1] as const;

/** Safe pitch-preserving time-stretch range; extreme rates fall back to native playbackRate. */
export const STRETCH_MIN = 0.25;
export const STRETCH_MAX = 4;

export function clampSpeed(rate: number): number {
  if (!Number.isFinite(rate) || rate <= 0) return 1;
  return Math.max(0.001, Math.round(rate * 1000) / 1000);
}

/** True when playback is at the song's original tempo (1x). */
export function isOriginalSpeed(rate: number): boolean {
  return Math.abs(clampSpeed(rate) - 1) < 0.001;
}

/** True when a non-unity rate should be pitch-stretched in software instead of native resampling. */
export function needsPitchStretch(rate: number): boolean {
  const next = clampSpeed(rate);
  return Math.abs(next - 1) >= 0.001 && next >= STRETCH_MIN && next <= STRETCH_MAX;
}

/** BPM the drummer feels at the current transport rate. */
export function effectiveBpm(bpm: number, rate: number): number {
  return Math.max(1, bpm) * clampSpeed(rate);
}
