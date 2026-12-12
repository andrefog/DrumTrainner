/** Seconds of count-in left before the first drum note when skipping a long intro. */
export const LEAD_IN_SEC = 2;

/**
 * File position where playback should start so the drummer hears `LEAD_IN_SEC`
 * before the first note. `firstNoteSec` is musical time (ticks), not the file
 * position. Positive `offsetSec` delays the chart, so the note sits later in
 * the file. Returns 0 when there is no note or the lead-in would pass the start.
 */
export function skipIntroStartSec(firstNoteSec: number | null, offsetSec: number): number {
  if (firstNoteSec == null || !Number.isFinite(firstNoteSec) || !Number.isFinite(offsetSec)) return 0;
  const audioAtNote = firstNoteSec + offsetSec;
  return Math.max(0, audioAtNote - LEAD_IN_SEC);
}
