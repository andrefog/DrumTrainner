import { activeLoopSpan, type LoopMarks } from "../train/loop";
import { barsToSeconds } from "../train/passage";

const SEEK_LOOP_TOLERANCE_SEC = 0.05;

/** Downbeat beat index for a 0-based sheet bar. */
export function beatForSheetBar(bar: number, beatsPerBar: number): number {
  const safeBar = Number.isFinite(bar) ? Math.max(0, Math.floor(bar)) : 0;
  const beats = Number.isFinite(beatsPerBar) && beatsPerBar > 0 ? beatsPerBar : 4;
  return safeBar * beats;
}

/**
 * Exact [aSec, bSec] audio span for a dragged bar range, honoring tempo maps and chart offset.
 * Falls back to constant-BPM math when the clock cannot supply a valid span.
 */
export function loopSpanForBars(
  startBar: number,
  endBar: number,
  beatsPerBar: number,
  audioTimeForBeat: (beat: number) => number,
  fallbackBpm: number,
): { aSec: number; bSec: number } {
  const first = Math.max(0, Math.floor(Math.min(startBar, endBar)));
  const last = Math.max(first, Math.floor(Math.max(startBar, endBar)));
  const beats = Number.isFinite(beatsPerBar) && beatsPerBar > 0 ? beatsPerBar : 4;
  const rawA = audioTimeForBeat(first * beats);
  const rawB = audioTimeForBeat((last + 1) * beats);
  if (Number.isFinite(rawA) && Number.isFinite(rawB) && rawB > rawA) {
    const round = (value: number) => Math.round(Math.max(0, value) * 1000) / 1000;
    return { aSec: round(rawA), bSec: round(rawB) };
  }
  return barsToSeconds(first, last, fallbackBpm, beats);
}

/**
 * True when an active A-B loop would immediately snap playback away from `targetSec`,
 * so clicking outside the loop should release it and let the song play freely from there.
 */
export function shouldDisableLoopOnSeek(marks: LoopMarks, targetSec: number): boolean {
  const span = activeLoopSpan(marks);
  if (!span || !Number.isFinite(targetSec)) return false;
  return targetSec < span.a - SEEK_LOOP_TOLERANCE_SEC || targetSec >= span.b - 0.01;
}
