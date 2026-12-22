/** Printed size of one drum measure. Shared by the sheet view and the playhead. */
export const SHEET_MEASURE_W = 200;
export const SHEET_SYSTEM_H = 168;
export const SHEET_STAFF_TOP = 72;
export const SHEET_GAP = 11;

/** How many full measures fit this width. Always at least one. */
export function measuresPerRow(viewportWidth: number, measureW = SHEET_MEASURE_W): number {
  return Math.max(1, Math.floor(viewportWidth / Math.max(1, measureW)));
}

/** X of a beat inside a measure, in the same space as the noteheads. */
export function noteX(beat: number, beatsPerBar: number, measureW = SHEET_MEASURE_W): number {
  const left = 36;
  const right = measureW - 24;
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
