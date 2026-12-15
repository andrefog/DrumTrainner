import { GOOD_MS } from "../pieces/mapping";
import { activeLoopSpan, type LoopMarks } from "../train/loop";

/** The playhead has reached the loop end and the count-in is not in the way. */
export function loopShouldRestart(input: {
  marks: LoopMarks;
  position: number;
  counting: boolean;
  locked: boolean;
  playing: boolean;
}): boolean {
  const span = activeLoopSpan(input.marks);
  if (!span || input.counting || input.locked) return false;
  if (!input.playing) return false;
  return input.position >= span.b;
}

/** A one-pass chart has reached its last beat, outside a loop. */
export function songShouldFinish(input: {
  finished: boolean;
  counting: boolean;
  locked: boolean;
  once: boolean;
  loopOn: boolean;
  playing: boolean;
  now: number;
  endAt: number;
}): boolean {
  if (input.finished || input.counting || input.locked) return false;
  if (!input.once || input.loopOn) return false;
  if (!input.playing) return false;
  return input.now >= input.endAt + GOOD_MS / 1000;
}
