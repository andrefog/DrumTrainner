/** Printed size of one drum measure. Shared by the sheet view and the playhead. */
export const SHEET_MEASURE_W = 200;
export const SHEET_SYSTEM_H = 156;
export const SHEET_STAFF_TOP = 58;
export const SHEET_GAP = 11;

/** How many measures fit a system at this viewport width. */
export function measuresPerRow(viewportWidth: number): number {
  if (viewportWidth < 720) return 2;
  if (viewportWidth < 1100) return 3;
  return 4;
}

/** X of a beat inside a measure, in the same space as the noteheads. */
export function noteX(beat: number, beatsPerBar: number, measureW = SHEET_MEASURE_W): number {
  const left = 26;
  const right = measureW - 16;
  const span = Math.max(1, beatsPerBar);
  const clamped = Math.min(span, Math.max(0, beat));
  return left + (clamped / span) * (right - left);
}

export function playheadBox(
  measureIndex: number,
  beatInBar: number,
  beatsPerBar: number,
  perRow: number,
): { x: number; y: number; h: number; row: number } {
  const rowSize = Math.max(1, perRow);
  const col = measureIndex % rowSize;
  const row = Math.floor(measureIndex / rowSize);
  const x = col * SHEET_MEASURE_W + noteX(beatInBar, beatsPerBar);
  const y = row * SHEET_SYSTEM_H + SHEET_STAFF_TOP - SHEET_GAP;
  return { x, y, h: SHEET_GAP * 6.6, row };
}
