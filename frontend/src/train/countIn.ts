import { effectiveBpm } from "./speed";

export const COUNT_IN_BEATS = 4;

/** Seconds between stick clicks at the song's effective BPM. */
export function countInBeatDurationSec(bpm: number, rate: number): number {
  return 60 / effectiveBpm(bpm, rate);
}

export function countInClickTimes(startAc: number, beatSec: number, beats = COUNT_IN_BEATS): number[] {
  const times: number[] = [];
  for (let i = 0; i < beats; i++) times.push(startAc + i * beatSec);
  return times;
}

/** AudioContext time when the downbeat — and the song — should start. */
export function countInDownbeat(startAc: number, beatSec: number, beats = COUNT_IN_BEATS): number {
  return startAc + beats * beatSec;
}

/** Which of 1–4 is on screen, or null once the downbeat has arrived. */
export function countInVisualBeat(
  now: number,
  startAc: number,
  beatSec: number,
  beats = COUNT_IN_BEATS,
): 1 | 2 | 3 | 4 | null {
  if (!(beatSec > 0) || !Number.isFinite(now) || !Number.isFinite(startAc)) return null;
  const elapsed = now - startAc;
  if (elapsed < 0 || elapsed >= beatSec * beats) return null;
  const beat = Math.floor(elapsed / beatSec) + 1;
  if (beat < 1 || beat > 4) return null;
  return beat as 1 | 2 | 3 | 4;
}
