import type { RawHit } from "./drumMap";
import type { SongSection, TempoEvent, TimeSignatureEvent } from "../song/types";

export type ChartDifficulty = "easy" | "medium" | "hard" | "expert";

export type ParsedChart = {
  title: string;
  artist: string;
  resolution: number;
  offsetSec: number;
  tempos: TempoEvent[];
  timeSignatures: TimeSignatureEvent[];
  sections: SongSection[];
  drums: Record<ChartDifficulty, RawHit[]>;
  warnings: string[];
};

const DRUM_SECTIONS: Record<string, ChartDifficulty> = {
  easydrums: "easy",
  mediumdrums: "medium",
  harddrums: "hard",
  expertdrums: "expert",
};

const emptyDrums = (): Record<ChartDifficulty, RawHit[]> => ({
  easy: [],
  medium: [],
  hard: [],
  expert: [],
});

export function parseChart(text: string): ParsedChart {
  const warnings: string[] = [];
  const drums = emptyDrums();
  const tempos: TempoEvent[] = [];
  const timeSignatures: TimeSignatureEvent[] = [];
  const sections: SongSection[] = [];
  let title = "";
  let artist = "";
  let resolution = 0;
  let offsetSec = 0;
  let sawOffset = false;
  let section = "";

  const body = text.replace(/^\uFEFF/, "");
  for (const raw of body.split(/\r?\n/)) {
    const line = stripComment(raw).trim();
    if (!line || line === "{" || line === "}") continue;
    const header = /^\[([^\]]+)\]$/.exec(line);
    if (header) {
      section = header[1].toLowerCase().replace(/\s+/g, "");
      continue;
    }

    if (section === "song") {
      const eq = line.indexOf("=");
      if (eq < 0) continue;
      const key = line.slice(0, eq).trim().toLowerCase();
      const value = unquote(line.slice(eq + 1).trim());
      if (key === "name") title = value;
      else if (key === "artist") artist = value;
      else if (key === "resolution") resolution = Number(value);
      else if (key === "offset") {
        offsetSec = Number(value);
        sawOffset = true;
      }
      continue;
    }

    const timed = /^(\d+)\s*=\s*([A-Za-z]+)\s*(.*)$/.exec(line);
    if (!timed) continue;
    const tick = Number(timed[1]);
    const kind = timed[2].toUpperCase();
    const rest = timed[3].trim();

    if (section === "synctrack") {
      if (kind === "B") {
        const milli = Number(rest.split(/\s+/)[0]);
        if (Number.isFinite(milli)) tempos.push({ tick, bpm: milli / 1000 });
      } else if (kind === "TS") {
        timeSignatures.push({ tick, ...parseTimeSignature(rest) });
      }
      continue;
    }

    if (section === "events" && kind === "E") {
      const name = sectionName(rest);
      if (name) sections.push({ tick, name });
      continue;
    }

    const difficulty = DRUM_SECTIONS[section];
    if (difficulty && kind === "N") {
      const [fretRaw, sustainRaw] = rest.split(/\s+/);
      const fret = Number(fretRaw);
      if (!Number.isFinite(fret)) continue;
      drums[difficulty].push({
        tick,
        value: fret,
        velocity: 100,
        durationTicks: Number(sustainRaw) || 0,
      });
    }
  }

  if (!resolution) {
    resolution = 192;
    warnings.push("Resolution ausente no .chart; usando 192 ticks por semínima.");
  }
  if (!tempos.length) {
    tempos.push({ tick: 0, bpm: 120 });
    warnings.push("SyncTrack sem BPM; usando 120.");
  }
  if (!timeSignatures.length) timeSignatures.push({ tick: 0, numerator: 4, denominator: 4 });
  if (!sawOffset) offsetSec = 0;

  tempos.sort((a, b) => a.tick - b.tick);
  timeSignatures.sort((a, b) => a.tick - b.tick);
  sections.sort((a, b) => a.tick - b.tick);

  return {
    title,
    artist,
    resolution,
    offsetSec: Number.isFinite(offsetSec) ? offsetSec : 0,
    tempos,
    timeSignatures,
    sections,
    drums,
    warnings,
  };
}

function parseTimeSignature(rest: string): { numerator: number; denominator: number } {
  const parts = rest.split(/\s+/).filter(Boolean).map(Number);
  const numerator = parts[0] > 0 ? parts[0] : 4;
  const exponent = parts.length > 1 && Number.isFinite(parts[1]) ? parts[1] : 2;
  const denominator = 2 ** exponent;
  return { numerator, denominator: denominator > 0 ? denominator : 4 };
}

function sectionName(rest: string): string | null {
  const text = unquote(rest.trim());
  const match = /^section\s+(.+)$/i.exec(text);
  return match ? match[1].trim() : null;
}

function unquote(value: string): string {
  const quoted = /^"(.*)"$/.exec(value);
  return (quoted ? quoted[1] : value).trim();
}

function stripComment(line: string): string {
  let quote = false;
  for (let i = 0; i < line.length - 1; i++) {
    const ch = line[i];
    if (ch === '"') quote = !quote;
    if (!quote && ch === "/" && line[i + 1] === "/") return line.slice(0, i);
  }
  return line;
}
