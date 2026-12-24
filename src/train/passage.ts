/** Bar range from a drag on the sheet, as file seconds the loop can use. */
export function barsToSeconds(
  startBar: number,
  endBar: number,
  bpm: number,
  beatsPerBar: number,
): { aSec: number; bSec: number } {
  const start = Math.max(0, Math.min(startBar, endBar));
  const end = Math.max(0, Math.max(startBar, endBar));
  const safeBpm = Number.isFinite(bpm) && bpm > 0 ? bpm : 120;
  const beats = Number.isFinite(beatsPerBar) && beatsPerBar > 0 ? beatsPerBar : 4;
  const barSec = (60 / safeBpm) * beats;
  const round = (value: number) => Math.round(value * 1000) / 1000;
  return { aSec: round(start * barSec), bSec: round((end + 1) * barSec) };
}
