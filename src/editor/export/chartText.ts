import { isCymbalLane } from "../lanes";
import type { LaneId, Song, SongNote, TimeSignatureEvent } from "../../song/types";

type Color = "red" | "yellow" | "blue" | "green";

const GEM: Record<LaneId, { fret: number; cymbal?: number; color?: Color }> = {
  kick: { fret: 0 },
  snare: { fret: 1, color: "red" },
  hihat: { fret: 2, cymbal: 66, color: "yellow" },
  tom_a: { fret: 2, color: "yellow" },
  ride: { fret: 3, cymbal: 67, color: "blue" },
  tom_m: { fret: 3, color: "blue" },
  crash: { fret: 4, cymbal: 68, color: "green" },
  surdo: { fret: 4, color: "green" },
};

const ACCENT: Record<Color, number> = { red: 34, yellow: 35, blue: 36, green: 37 };
const GHOST: Record<Color, number> = { red: 40, yellow: 41, blue: 42, green: 43 };

/**
 * Clone Hero / Moonscraper text. Expert pro drums: cymbal markers 66/67/68,
 * accent modifiers 34–37, ghost modifiers 40–43.
 * A tom and a cymbal of the same color cannot share a tick in this format.
 */
export function songToChart(song: Song): string {
  const lines = [
    "[Song]",
    "{",
    `  Name = ${quote(song.title)}`,
    `  Artist = ${quote(song.artist)}`,
    `  Offset = ${formatOffset(song.offsetMs)}`,
    `  Resolution = ${song.resolution}`,
    "}",
    "[SyncTrack]",
    "{",
  ];
  for (const meter of song.timeSignatures) lines.push(`  ${meter.tick} = ${formatMeter(meter)}`);
  for (const tempo of song.tempo) lines.push(`  ${tempo.tick} = B ${Math.round(tempo.bpm * 1000)}`);
  lines.push("}");
  if (song.sections?.length) {
    lines.push("[Events]", "{");
    for (const section of song.sections) lines.push(`  ${section.tick} = E ${quote(`section ${section.name}`)}`);
    lines.push("}");
  }
  lines.push("[ExpertDrums]", "{");
  for (const line of drumLines(song.notes)) lines.push(`  ${line}`);
  lines.push("}", "");
  return lines.join("\n");
}

function drumLines(notes: SongNote[]): string[] {
  const groups = new Map<number, SongNote[]>();
  for (const note of notes) {
    if (note.tick == null) continue;
    const tick = Math.round(note.tick);
    const list = groups.get(tick);
    if (list) list.push(note);
    else groups.set(tick, [note]);
  }
  const ticks = [...groups.keys()].sort((a, b) => a - b);
  const lines: string[] = [];
  for (const tick of ticks) {
    const group = groups.get(tick) ?? [];
    const frets = new Set<number>();
    const accents = new Set<number>();
    const ghosts = new Set<number>();
    for (const note of group) {
      const gem = GEM[note.lane];
      frets.add(gem.fret);
      if (gem.cymbal && (note.flags?.cymbal || isCymbalLane(note.lane))) frets.add(gem.cymbal);
      if (!gem.color) continue;
      if (note.flags?.accent) accents.add(ACCENT[gem.color]);
      else if (note.flags?.ghost) ghosts.add(GHOST[gem.color]);
    }
    for (const fret of [...frets, ...accents, ...ghosts].sort((a, b) => a - b)) {
      lines.push(`${tick} = N ${fret} 0`);
    }
  }
  return lines;
}

function formatMeter(meter: TimeSignatureEvent): string {
  const exponent = Math.round(Math.log2(meter.denominator));
  if (2 ** exponent !== meter.denominator) return `TS ${meter.numerator}`;
  if (exponent === 2) return `TS ${meter.numerator}`;
  return `TS ${meter.numerator} ${exponent}`;
}

function formatOffset(offsetMs: number): string {
  const seconds = Math.round(offsetMs) / 1000;
  return String(seconds);
}

function quote(value: string): string {
  return `"${value.replace(/[\r\n"]/g, " ").trim()}"`;
}
