import { isFootPiece } from "../notation/sticking";
import type { Note, Score, Section, SectionKind } from "../types/score";
import { laneToPiece } from "./lanes";
import { normalizeTempoMap, quartersPerBar, splitQuarter, beatAtMusicalSeconds } from "./time";
import type { Song } from "./types";

/**
 * Adapt a song.json chart to the player score.
 *
 * The live clock still stores one `timeSignature[0]` as quarter-notes per bar
 * (4/4 stays [4, 4]; 6/8 becomes 3 quarter-notes, i.e. [3, 4]). The original
 * meter stays on the song. Tempo changes and offset stay on the transport
 * (`transportFromSong`), not on this score — `bpm` is only the opening tempo.
 * Notes use musical quarter-notes (`bar` + `t`), so a later tempo change does
 * not squash the grid.
 */
export function songToScore(song: Song): Score {
  const signature = song.timeSignatures[0] ?? { numerator: 4, denominator: 4 };
  const bpb = quartersPerBar(signature.numerator, signature.denominator);
  const spans = normalizeTempoMap(song.tempo, song.resolution);
  const offsetSec = song.offsetMs / 1000;
  const notes: Note[] = [];

  for (const note of song.notes) {
    const quarter = note.tick != null
      ? note.tick / song.resolution
      : beatAtMusicalSeconds((note.time ?? 0) - offsetSec, spans);
    if (!Number.isFinite(quarter)) continue;
    const { bar, t } = splitQuarter(quarter, bpb);
    if (bar < 0) continue;
    const piece = laneToPiece(note.lane, note.flags);
    const out: Note = {
      bar,
      t,
      piece,
      vel: note.velocity,
    };
    if (!isFootPiece(piece)) {
      if (note.hand) out.hand = note.hand;
      if (note.graceHand) out.graceHand = note.graceHand;
    }
    notes.push(out);
  }

  let lastBar = 0;
  for (const note of notes) lastBar = Math.max(lastBar, note.bar);
  const sections = toSections(song, bpb, lastBar);

  return {
    version: 1,
    title: song.artist ? `${song.artist} — ${song.title}` : song.title,
    bpm: song.tempo[0]?.bpm ?? 120,
    timeSignature: [bpb, 4],
    audio: { drums: null, backing: null },
    sections,
    notes,
  };
}

function toSections(song: Song, bpb: number, lastBar: number): Section[] {
  const end = Math.max(lastBar + 1, 1);
  const named = (song.sections ?? [])
    .map((section) => ({
      name: section.name.replace(/^section\s+/i, "").trim() || "Seção",
      bar: Math.max(0, splitQuarter(section.tick / song.resolution, bpb).bar),
    }))
    .filter((section) => section.bar < end)
    .sort((a, b) => a.bar - b.bar);

  const points: { bar: number; name: string }[] = [];
  for (const section of named) {
    const last = points[points.length - 1];
    if (last && last.bar === section.bar) last.name = section.name;
    else points.push(section);
  }
  if (!points.length || points[0].bar > 0) {
    points.unshift({ bar: 0, name: song.title || "Música" });
  }

  return points.map((point, index) => {
    const next = index + 1 < points.length ? points[index + 1].bar : end;
    return {
      id: `sec-${index}`,
      name: point.name,
      startBar: point.bar,
      barCount: Math.max(1, next - point.bar),
      kind: sectionKind(point.name),
    };
  });
}

function sectionKind(name: string): SectionKind {
  if (/virada|fill|solo/i.test(name)) return "fill";
  if (/refr[aã]o|chorus/i.test(name)) return "chorus";
  if (/verso|groove|verse/i.test(name)) return "groove";
  return "other";
}
