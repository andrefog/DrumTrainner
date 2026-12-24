import { clampSpeed } from "../train/speed";

/** File seconds advanced by an AudioContext elapsed time at the given rate. */
export function fileAdvance(elapsedAc: number, rate: number): number {
  if (elapsedAc <= 0) return 0;
  return elapsedAc * clampSpeed(rate);
}

/**
 * AudioContext seconds corresponding to a file-time delta.
 * Rate below 1 stretches the same file span across more real time.
 */
export function stretchedDelta(fileDeltaSec: number, rate: number): number {
  return fileDeltaSec / clampSpeed(rate);
}

/**
 * When the playhead is before file 0, how long to wait before the buffer starts.
 * The wait is real time, so a slower rate holds the silence longer.
 */
export function prerollDelay(filePos: number, rate: number): number {
  if (filePos >= 0) return 0;
  return -filePos / clampSpeed(rate);
}
