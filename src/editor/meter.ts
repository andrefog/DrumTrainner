import { quartersPerBar } from "../song/time";
import type { Song, TimeSignatureEvent } from "../song/types";

export function openingMeter(song: Song): TimeSignatureEvent {
  return song.timeSignatures[0] ?? { tick: 0, numerator: 4, denominator: 4 };
}

/** Ticks in one bar at the opening meter. The player grid uses this same span. */
export function barWidthTicks(song: Song): number {
  const meter = openingMeter(song);
  const quarters = quartersPerBar(meter.numerator, meter.denominator);
  const ppq = song.resolution > 0 ? song.resolution : 480;
  return Math.max(1, Math.round(ppq * quarters));
}

/** Ticks in one beat of the opening meter (a quarter in 4/4, an eighth in 6/8). */
export function beatUnitTicks(song: Song): number {
  const meter = openingMeter(song);
  const ppq = song.resolution > 0 ? song.resolution : 480;
  return Math.max(1, Math.round((ppq * 4) / meter.denominator));
}

export function barStartTick(song: Song, bar: number): number {
  return Math.max(0, bar) * barWidthTicks(song);
}

/** How many bars the notes and section markers occupy. Empty charts are one bar. */
export function inferBarCount(song: Song): number {
  const width = barWidthTicks(song);
  let last = 0;
  for (const note of song.notes) last = Math.max(last, note.tick ?? 0);
  for (const section of song.sections ?? []) last = Math.max(last, section.tick);
  if (last <= 0 && song.notes.length === 0) return 1;
  return Math.max(1, Math.floor(last / width) + 1);
}

export function stepsPerBar(song: Song, step: number): number {
  return barTicks(song, 0, step).length;
}

/** Tick position of each grid line inside one bar. */
export function barTicks(song: Song, bar: number, step: number): number[] {
  const start = barStartTick(song, bar);
  const end = start + barWidthTicks(song);
  const size = step > 0 ? step : 1;
  const ticks: number[] = [];
  for (let tick = start; tick < end; tick += size) ticks.push(tick);
  return ticks.length ? ticks : [start];
}

/** How many grid steps fall inside one beat. 0 when the snap does not divide the beat. */
export function stepsPerBeat(song: Song, step: number): number {
  if (step <= 0) return 0;
  const unit = beatUnitTicks(song);
  return unit % step === 0 ? unit / step : 0;
}
