/**
 * DrumTrainner song.json — version 1.
 *
 * Musical position is a tick at `resolution` ticks per quarter note.
 * `note.time` is seconds in the audio file, including `offsetMs`
 * (positive offset delays the chart relative to the audio).
 * Lane ids are stable English keys; Portuguese labels live in `LANE_LABELS`.
 */

import type { Hand } from "../types/score";

export const SONG_VERSION = 1;

export const LANES = [
  "kick",
  "snare",
  "hihat",
  "tom_a",
  "ride",
  "tom_m",
  "crash",
  "surdo",
] as const;

export type LaneId = (typeof LANES)[number];

export type NoteFlags = {
  /** Louder chart accent (Clone Hero / Rock Band dynamics). */
  accent?: boolean;
  /** Quieter ghost note. */
  ghost?: boolean;
  /** Hi-hat open (General MIDI 46). Closed is the default. */
  open?: boolean;
  /** Hi-hat pedal chick (General MIDI 44). */
  pedal?: boolean;
  /** Source pad was a cymbal rather than a tom. */
  cymbal?: boolean;
};

export type SongNote = {
  /** Seconds from the start of the audio, after `offsetMs` is applied. */
  time?: number;
  /** Tick position. Together with `resolution` this is the musical clock. */
  tick?: number;
  lane: LaneId;
  /** 1–127. */
  velocity: number;
  flags?: NoteFlags;
  /** Optional canonical sticking hand ('R' | 'L'). Never set on feet. */
  hand?: Hand;
  /** Optional grace-note hand for flams. */
  graceHand?: Hand;
};

export type TempoEvent = {
  tick: number;
  bpm: number;
};

export type TimeSignatureEvent = {
  tick: number;
  numerator: number;
  denominator: number;
};

export type SongSection = {
  tick: number;
  name: string;
};

/** Optional file names. Blob URLs are playback-only and are not written here. */
export type SongAudio = {
  /** Drumless accompaniment. */
  backing?: string | null;
  /** Alias for a drumless file (`no_drums.ogg` and similar). */
  no_drums?: string | null;
  drums?: string | null;
  /** Full mix (`song.ogg` in a Clone Hero folder). */
  mix?: string | null;
};

export type UnmappedNote = {
  /** MIDI note number, or a .chart fret number. */
  note: number;
  count: number;
  label?: string;
};

export type SongSource = {
  format?: "midi" | "chart" | "chart-midi" | "song";
  fileName?: string;
  trackName?: string;
  difficulty?: string;
  drumStyle?: "4-lane" | "pro" | "5-lane";
  /** Chart author from song.ini / `.sng` metadata. */
  charter?: string;
  warnings?: string[];
  unmapped?: UnmappedNote[];
};

export type Song = {
  version: typeof SONG_VERSION;
  title: string;
  artist: string;
  /** Ticks per quarter note. */
  resolution: number;
  /** Global chart offset in milliseconds. Positive delays notes vs the audio. */
  offsetMs: number;
  tempo: TempoEvent[];
  timeSignatures: TimeSignatureEvent[];
  audio?: SongAudio;
  sections?: SongSection[];
  notes: SongNote[];
  source?: SongSource;
};

export type SongIssue = { path: string; message: string };

export type SongParseResult =
  | { ok: true; song: Song }
  | { ok: false; errors: string[] };
