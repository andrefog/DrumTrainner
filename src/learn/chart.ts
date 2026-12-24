import { extractWaitPassage, totalBarsInScore, type WaitPassage } from "../engine/waitPassage";
import { createExercise } from "../editor/templates";
import { isCymbalLane } from "../editor/lanes";
import { emptySong } from "../editor/document";
import { barWidthTicks } from "../editor/meter";
import { sortNotes } from "../editor/notes";
import { PIECE_ORDER } from "../pieces/mapping";
import { laneToPiece } from "../song/lanes";
import { quartersPerBar, roundSec, secondsAtTick } from "../song/time";
import type { LaneId, NoteFlags, Song, SongNote } from "../song/types";
import { parseSong } from "../song/validate";
import { songToScore } from "../song/toScore";
import type { PieceId, Score } from "../types/score";
import { COPY } from "./copy";
import type { Lesson, LessonMeter, PatternCell, PatternLayer } from "./types";

export const DEFAULT_METER: LessonMeter = [4, 4];

export function lessonMeter(lesson: Pick<Lesson, "meter">): LessonMeter {
  const meter = lesson.meter;
  if (!meter || !(meter[0] > 0) || !(meter[1] > 0)) return DEFAULT_METER;
  return meter;
}

export function lessonQuartersPerBar(lesson: Pick<Lesson, "meter">): number {
  const meter = lessonMeter(lesson);
  return quartersPerBar(meter[0], meter[1]);
}

export function meterLabel(meter: LessonMeter = DEFAULT_METER): string {
  return `${meter[0]}/${meter[1]}`;
}

export function clampLessonBpm(lesson: Pick<Lesson, "bpmMin" | "bpmTarget">, bpm: number): number {
  const min = Math.round(lesson.bpmMin);
  const target = Math.max(min, Math.round(lesson.bpmTarget));
  if (!Number.isFinite(bpm)) return min;
  return Math.min(target, Math.max(min, Math.round(bpm)));
}

export function songFromPatterns(input: {
  title: string;
  bpm: number;
  bars: number;
  layers: readonly PatternLayer[];
  artist?: string;
  meter?: LessonMeter;
}): Song {
  const bars = Math.max(1, Math.round(input.bars));
  const meter = input.meter ?? DEFAULT_METER;
  const song = emptySong({
    title: input.title,
    artist: input.artist ?? COPY.artist,
    bpm: input.bpm > 0 ? input.bpm : 60,
    numerator: meter[0],
    denominator: meter[1],
  });
  const placed = new Map<string, SongNote>();
  const span = quartersPerBar(meter[0], meter[1]);
  for (const layer of input.layers) {
    for (let bar = 0; bar < bars; bar++) {
      if (layer.onlyBars && !layer.onlyBars.includes(bar)) continue;
      for (const cell of layer.cells) place(placed, song, bar, cell, span);
    }
  }
  return {
    ...song,
    sections: [{ tick: 0, name: input.title }],
    notes: sortNotes([...placed.values()]),
  };
}

export function lessonSong(lesson: Lesson, bpm = lesson.bpmMin): Song {
  if (lesson.chart.kind === "slice") return lesson.chart.song;
  const tempo = clampLessonBpm(lesson, bpm);
  const song = lesson.chart.kind === "template" ? fromTemplate(lesson, tempo) : fromPattern(lesson, tempo);
  const parsed = parseSong(song);
  if (!parsed.ok) throw new Error(parsed.errors.join("; "));
  return parsed.song;
}

export function lessonScore(lesson: Lesson, bpm = lesson.bpmMin): Score {
  return songToScore(lessonSong(lesson, bpm));
}

/** Converts a Learn lesson into the unified WaitPassage consumed by WaitModeScreen ("Treinar"). */
export function lessonToWaitPassage(lesson: Lesson, bpm = lesson.bpmMin): WaitPassage {
  const tempo = clampLessonBpm(lesson, bpm);
  const score = lessonScore(lesson, tempo);
  const totalBars = totalBarsInScore(score);
  return extractWaitPassage({
    title: lesson.title,
    score,
    startBar: 0,
    endBar: Math.max(0, totalBars - 1),
    bpm: tempo,
  });
}

export function piecesInSong(song: Song): PieceId[] {
  const found = new Set<PieceId>();
  for (const note of song.notes) found.add(laneToPiece(note.lane, note.flags));
  return PIECE_ORDER.filter((id) => found.has(id));
}

function fromTemplate(lesson: Lesson, bpm: number): Song {
  if (lesson.chart.kind !== "template") return fromPattern(lesson, bpm);
  const doc = createExercise({
    title: lesson.title,
    artist: COPY.artist,
    bpm,
    numerator: 4,
    denominator: 4,
    bars: lesson.bars,
    template: lesson.chart.template,
  });
  return { ...doc.song, sections: [{ tick: 0, name: lesson.title }] };
}

function fromPattern(lesson: Lesson, bpm: number): Song {
  const layers = lesson.chart.kind === "pattern" ? lesson.chart.layers : [];
  return songFromPatterns({
    title: lesson.title,
    artist: COPY.artist,
    bpm,
    bars: lesson.bars,
    layers,
    meter: lessonMeter(lesson),
  });
}

function place(
  notes: Map<string, SongNote>,
  song: Song,
  bar: number,
  cell: PatternCell,
  span: number,
) {
  if (!Number.isFinite(cell.quarter) || cell.quarter < 0 || cell.quarter >= span) return;
  const tick = bar * barWidthTicks(song) + Math.round(cell.quarter * song.resolution);
  const velocity = velocityFor(cell);
  const key = `${tick}:${cell.lane}:${flagKey(cell.flags)}`;
  const existing = notes.get(key);
  if (existing && existing.velocity >= velocity) return;
  notes.set(key, noteAt(song, tick, cell, velocity));
}

function flagKey(flags?: NoteFlags): string {
  if (!flags) return "";
  return `${flags.open ? "o" : ""}${flags.pedal ? "p" : ""}${flags.ghost ? "g" : ""}${flags.accent ? "a" : ""}`;
}

function noteAt(song: Song, tick: number, cell: PatternCell, velocity: number): SongNote {
  const note: SongNote = {
    tick,
    lane: cell.lane,
    velocity,
    time: roundSec(secondsAtTick(tick, song.resolution, song.tempo, song.offsetMs / 1000)),
  };
  const flags = mergeFlags(cell.lane, cell.flags);
  if (flags) note.flags = flags;
  if (cell.hand && cell.lane !== "kick" && !cell.flags?.pedal) note.hand = cell.hand;
  if (cell.graceHand && cell.lane !== "kick" && !cell.flags?.pedal) note.graceHand = cell.graceHand;
  return note;
}

function mergeFlags(lane: LaneId, given?: NoteFlags): NoteFlags | undefined {
  const flags: NoteFlags = { ...(given ?? {}) };
  if (isCymbalLane(lane)) flags.cymbal = true;
  return Object.keys(flags).length ? flags : undefined;
}

function velocityFor(cell: PatternCell): number {
  if (cell.velocity != null && Number.isFinite(cell.velocity)) return clampVelocity(cell.velocity);
  if (cell.flags?.ghost) return 46;
  if (cell.flags?.accent) return 122;
  if (cell.lane === "hihat") return Number.isInteger(cell.quarter) ? 90 : 70;
  if (cell.lane === "snare") return 112;
  if (cell.lane === "kick") return 110;
  if (cell.lane === "crash") return 118;
  return 104;
}

function clampVelocity(value: number): number {
  return Math.min(127, Math.max(1, Math.round(value)));
}
