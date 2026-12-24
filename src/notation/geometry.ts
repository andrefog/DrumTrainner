import { SHEET_STEP, isCymbalPiece } from "../pieces/art";
import type { Hand } from "../types/score";
import { isFootPiece } from "./sticking";

/** Printed size of one drum measure. Shared by the sheet view and the playhead. */
export const SHEET_MEASURE_W = 200;
export const SHEET_SYSTEM_H = 156;
export const SHEET_STAFF_TOP = 60;
export const SHEET_GAP = 11;
export const SHEET_STICKING_Y_ROW0 = 33;
export const SHEET_STICKING_Y_ROW1 = 22;

/** Restored base stem-direction rule: kick and high voices above line 3 point down; snare/mid/floor tom point up. */
export function sheetNoteStemDown(piece: string): boolean {
  const step = SHEET_STEP[piece] ?? 2;
  return piece === "kick" || step < 2;
}

export function sheetNoteStemAnchor(
  piece: string,
  x: number,
  y: number,
): { stemX: number; stemStartY: number; stemEndY: number; stemDown: boolean } {
  const stemDown = sheetNoteStemDown(piece);
  const cymbal = isCymbalPiece(piece);
  const offset = cymbal ? 4.4 : 6;
  const stemX = x + (stemDown ? -offset : offset);
  const stemStartY = cymbal && stemDown ? y + 3.6 : y;
  const stemEndY = y + (stemDown ? SHEET_GAP * 2.2 : -SHEET_GAP * 2.2);
  return { stemX, stemStartY, stemEndY, stemDown };
}

export type SheetStickingMark = { x: number; hand: Hand; row: 0 | 1; isAuto: boolean };

/**
 * Builds hand-sticking marks strictly for non-foot hand notes.
 * In rudiment drills, a flam is stored as a separate grace companion hit 0.06–0.08 beats before the primary hit;
 * skip only those immediate companion grace hits so regular hand notes in the same bar keep their R/L sticking.
 */
export function buildSheetStickingMarks(
  notes: readonly { piece: string; t: number; hand?: Hand; graceHand?: Hand; stickingOrigin?: "explicit" | "auto" }[],
  beats: number,
  measureW = SHEET_MEASURE_W,
): SheetStickingMark[] {
  const handNotes = notes.filter(
    (n): n is typeof n & { hand: Hand } => (n.hand === "R" || n.hand === "L") && !isFootPiece(n.piece),
  );
  if (handNotes.length === 0) return [];
  const flamMains = handNotes.filter((n) => n.graceHand != null);
  const filtered =
    flamMains.length === 0
      ? handNotes
      : handNotes.filter((n) => {
          if (n.graceHand != null) return true;
          return !flamMains.some(
            (main) =>
              main.piece === n.piece &&
              main.graceHand === n.hand &&
              main.t - n.t > 0 &&
              main.t - n.t <= 0.12,
          );
        });

  const bySlot = new Map<number, typeof filtered>();
  for (const n of filtered) {
    const key = Math.round(n.t * 48);
    const list = bySlot.get(key);
    if (list) list.push(n);
    else bySlot.set(key, [n]);
  }

  const marks: SheetStickingMark[] = [];
  for (const group of bySlot.values()) {
    const sorted = [...group].sort((a, b) => (SHEET_STEP[a.piece] ?? 2) - (SHEET_STEP[b.piece] ?? 2));
    const seen = new Set<Hand>();
    let row: 0 | 1 = 0;
    for (const n of sorted) {
      if (seen.has(n.hand)) continue;
      seen.add(n.hand);
      marks.push({
        x: noteX(n.t, beats, measureW),
        hand: n.hand,
        row,
        isAuto: n.stickingOrigin === "auto",
      });
      if (row === 0) row = 1;
      else break;
    }
  }
  return marks;
}

/** How many full measures fit this width. Always at least one. */
export function measuresPerRow(viewportWidth: number, measureW = SHEET_MEASURE_W): number {
  return Math.max(1, Math.floor(viewportWidth / Math.max(1, measureW)));
}

export const SHEET_NOTE_PAD_L = 36;
export const SHEET_NOTE_PAD_R = 24;

/** X of a beat inside a measure, in the same space as the noteheads. */
export function noteX(beat: number, beatsPerBar: number, measureW = SHEET_MEASURE_W): number {
  const left = SHEET_NOTE_PAD_L;
  const right = measureW - SHEET_NOTE_PAD_R;
  const span = Math.max(1, beatsPerBar);
  const clamped = Math.min(span, Math.max(0, beat));
  return left + (clamped / span) * (right - left);
}

export function playheadBox(
  measureIndex: number,
  beatInBar: number,
  beatsPerBar: number,
  perRow: number,
  measureW = SHEET_MEASURE_W,
  renderedMeasureW = measureW,
): { x: number; y: number; h: number; row: number } {
  const rowSize = Math.max(1, perRow);
  const col = measureIndex % rowSize;
  const row = Math.floor(measureIndex / rowSize);
  const scale = measureW > 0 ? renderedMeasureW / measureW : 1;
  const x = col * renderedMeasureW + noteX(beatInBar, beatsPerBar, measureW) * scale;
  const rowHeight = SHEET_SYSTEM_H * scale;
  const y = row * rowHeight + (SHEET_STAFF_TOP - SHEET_GAP) * scale;
  return { x, y, h: SHEET_GAP * 6.6 * scale, row };
}
