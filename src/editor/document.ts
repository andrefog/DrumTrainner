import { SONG_VERSION, type Song } from "../song/types";
import { parseSong } from "../song/validate";
import type { EditorDoc } from "./types";
import { inferBarCount } from "./meter";
import { retime } from "./notes";

export const EDITOR_RESOLUTION = 480;
export const MAX_BARS = 128;

export const METERS = [
  { label: "4/4", numerator: 4, denominator: 4 },
  { label: "3/4", numerator: 3, denominator: 4 },
  { label: "2/4", numerator: 2, denominator: 4 },
  { label: "6/8", numerator: 6, denominator: 8 },
] as const;

export function clampBars(bars: number): number {
  if (!Number.isFinite(bars)) return 4;
  return Math.max(1, Math.min(MAX_BARS, Math.round(bars)));
}

export function documentFromSong(song: Song, bars?: number): EditorDoc {
  const parsed = parseSong(song);
  const clean = parsed.ok ? parsed.song : song;
  const count = bars ?? inferBarCount(clean);
  return { song: clean, barCount: clampBars(count) };
}

export function setTitle(doc: EditorDoc, title: string): EditorDoc {
  const clean = title.trim();
  if (!clean || clean === doc.song.title) return doc;
  return { ...doc, song: { ...doc.song, title: clean } };
}

export function setArtist(doc: EditorDoc, artist: string): EditorDoc {
  const clean = artist.trim();
  if (clean === doc.song.artist) return doc;
  return { ...doc, song: { ...doc.song, artist: clean } };
}

/** Changes the opening tempo and leaves later tempo events where they are. */
export function setOpeningBpm(doc: EditorDoc, bpm: number): EditorDoc {
  if (!Number.isFinite(bpm) || bpm <= 0) return doc;
  const value = Math.round(bpm * 1000) / 1000;
  const current = doc.song.tempo[0]?.bpm;
  if (current === value) return doc;
  const tempo = doc.song.tempo.length
    ? doc.song.tempo.map((event, index) => (index === 0 ? { ...event, bpm: value } : event))
    : [{ tick: 0, bpm: value }];
  return { ...doc, song: retime({ ...doc.song, tempo }) };
}

export function setMeter(doc: EditorDoc, numerator: number, denominator: number): EditorDoc {
  if (!(numerator > 0) || !(denominator > 0)) return doc;
  const first = doc.song.timeSignatures[0];
  if (first?.numerator === numerator && first.denominator === denominator) return doc;
  const timeSignatures = doc.song.timeSignatures.length
    ? doc.song.timeSignatures.map((event, index) =>
        index === 0 ? { ...event, numerator, denominator } : event,
      )
    : [{ tick: 0, numerator, denominator }];
  return { ...doc, song: { ...doc.song, timeSignatures } };
}

export function setOffsetMs(doc: EditorDoc, offsetMs: number): EditorDoc {
  if (!Number.isFinite(offsetMs)) return doc;
  const value = Math.round(offsetMs);
  if (value === doc.song.offsetMs) return doc;
  return { ...doc, song: retime({ ...doc.song, offsetMs: value }) };
}

export function emptySong(input: {
  title: string;
  artist: string;
  bpm: number;
  numerator: number;
  denominator: number;
}): Song {
  return {
    version: SONG_VERSION,
    title: input.title.trim() || "Exercício",
    artist: input.artist.trim(),
    resolution: EDITOR_RESOLUTION,
    offsetMs: 0,
    tempo: [{ tick: 0, bpm: input.bpm > 0 ? input.bpm : 100 }],
    timeSignatures: [{ tick: 0, numerator: input.numerator, denominator: input.denominator }],
    notes: [],
  };
}
