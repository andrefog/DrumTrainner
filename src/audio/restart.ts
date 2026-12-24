import { activeLoopSpan, type LoopMarks } from "../train/loop";

export type TransportHold = "playing" | "paused" | "stopped";

export type TransportStep =
  | { action: "pause" }
  | { action: "resume" }
  | { action: "restart"; atSec: number };

/** File position for the play that follows Stop: the loop start, or the top of the chart. */
export function restartFileSec(marks: LoopMarks): number {
  if (!marks.enabled) return 0;
  return activeLoopSpan(marks)?.a ?? 0;
}

export function nextTransport(hold: TransportHold, marks: LoopMarks): TransportStep {
  if (hold === "playing") return { action: "pause" };
  if (hold === "paused") return { action: "resume" };
  return { action: "restart", atSec: restartFileSec(marks) };
}
