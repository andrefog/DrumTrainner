import { SHEET_NOTE_PAD_L, SHEET_NOTE_PAD_R } from "./geometry";
import { activeLoopSpan, type LoopMarks } from "../train/loop";
import { barsToSeconds } from "../train/passage";

const SEEK_LOOP_TOLERANCE_SEC = 0.05;
const NOTE_SNAP_TOLERANCE_BEATS = 0.35;

/** Downbeat beat index for a 0-based sheet bar. */
export function beatForSheetBar(bar: number, beatsPerBar: number): number {
  const safeBar = Number.isFinite(bar) ? Math.max(0, Math.floor(bar)) : 0;
  const beats = Number.isFinite(beatsPerBar) && beatsPerBar > 0 ? beatsPerBar : 4;
  return safeBar * beats;
}

/**
 * Maps a click's local horizontal offset inside a rendered measure SVG back to a
 * beat offset `[0, beats)`. If a real note exists within `NOTE_SNAP_TOLERANCE_BEATS`,
 * snaps cleanly onto that note's exact beat; otherwise snaps to a sixteenth grid.
 */
export function beatInMeasureFromX(
  localX: number,
  renderedMeasureW: number,
  measureW: number,
  beats: number,
  noteBeats?: readonly number[],
): number {
  const safeBeats = Number.isFinite(beats) && beats > 0 ? beats : 4;
  if (!(renderedMeasureW > 0) || !(measureW > 0)) return 0;
  const svgX = (localX / renderedMeasureW) * measureW;
  const innerW = Math.max(1, measureW - SHEET_NOTE_PAD_L - SHEET_NOTE_PAD_R);
  const rawBeat = ((svgX - SHEET_NOTE_PAD_L) / innerW) * safeBeats;
  const clamped = Math.max(0, Math.min(safeBeats - 0.001, rawBeat));

  if (noteBeats && noteBeats.length > 0) {
    let bestBeat: number | null = null;
    let bestDist = NOTE_SNAP_TOLERANCE_BEATS;
    for (const t of noteBeats) {
      const dist = Math.abs(t - clamped);
      if (dist <= bestDist) {
        bestDist = dist;
        bestBeat = t;
      }
    }
    if (bestBeat != null) {
      return Math.max(0, Math.min(safeBeats - 0.001, bestBeat));
    }
  }

  const quantized = Math.round(clamped * 4) / 4;
  return Math.max(0, Math.min(safeBeats - 0.25, quantized));
}

export type SheetClickAction =
  | { kind: "seek"; bar: number; beatInBar: number; keepSelection: false }
  | { kind: "select-bar"; start: number; end: number };

/**
 * Pure 2-step click interaction policy for the main SheetView:
 * - 1st simple click on a bar/note: moves the playhead ONLY (never locks/selects the bar).
 * - 2nd simple click on the SAME bar when the playhead is already in that bar: selects that bar.
 * - Clicking an already-selected single bar again: clears selection and seeks to the clicked beat.
 */
export function decideSheetClickAction(input: {
  clickedStartBar: number;
  clickedEndBar: number;
  clickedBeatInBar: number;
  currentPlayheadBeat: number;
  beatsPerBar: number;
  lastSeekedBar: number | null;
  selection: { start: number; end: number } | null;
}): SheetClickAction {
  const beats = Math.max(1, input.beatsPerBar);
  const start = Math.min(input.clickedStartBar, input.clickedEndBar);
  const end = Math.max(input.clickedStartBar, input.clickedEndBar);
  const playheadBar = Math.floor(Math.max(0, input.currentPlayheadBeat) / beats);
  const alreadySelectedSameBar =
    input.selection != null &&
    Math.min(input.selection.start, input.selection.end) === start &&
    Math.max(input.selection.start, input.selection.end) === end;

  if (alreadySelectedSameBar) {
    return {
      kind: "seek",
      bar: start,
      beatInBar: input.clickedBeatInBar,
      keepSelection: false,
    };
  }

  const playheadInClickedBar =
    playheadBar >= start &&
    playheadBar <= end &&
    (input.lastSeekedBar === start || input.currentPlayheadBeat > 0.01);

  if (playheadInClickedBar) {
    return { kind: "select-bar", start, end };
  }

  return {
    kind: "seek",
    bar: start,
    beatInBar: input.clickedBeatInBar,
    keepSelection: false,
  };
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
