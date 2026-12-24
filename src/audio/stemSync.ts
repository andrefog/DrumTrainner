import { clampSpeed, needsPitchStretch } from "../train/speed";
import { prerollDelay } from "./transport";
import { playbackSkipReason } from "./stemCatalog";

export type StemStartPlan = {
  error: "past-end" | "stretching" | null;
  offsetSec: number;
  when: number;
};

/**
 * When a stem buffer should start so it meets the transport beat.
 * Musical time still comes from the clock; this only places the buffer.
 */
export function planStemStart(input: {
  filePos: number;
  rate: number;
  audioNow: number;
  beatTime: number;
  durations: number[];
  stretchReady: boolean;
}): StemStartPlan {
  const rate = clampSpeed(input.rate);
  const clamped = input.filePos > -1e-4 && input.filePos < 0 ? 0 : input.filePos;
  const delay = prerollDelay(clamped, rate);
  const offsetSec = clamped < 0 ? 0 : clamped;
  const when = Math.max(input.audioNow + 0.02, input.beatTime) + delay;
  if (playbackSkipReason(offsetSec, input.durations) === "past-end") {
    return { error: "past-end", offsetSec, when };
  }
  if (needsPitchStretch(rate) && !input.stretchReady) {
    return { error: "stretching", offsetSec, when };
  }
  return { error: null, offsetSec, when };
}
