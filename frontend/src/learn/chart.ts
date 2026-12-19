import { extractWaitPassage, totalBarsInScore, type WaitPassage } from "../engine/waitPassage";
import { createExercise } from "../editor/templates";
import { isCymbalLane } from "../editor/lanes";
import { emptySong } from "../editor/document";
import { barWidthTicks } from "../editor/meter";
import { sortNotes } from "../editor/notes";
import { PIECE_ORDER } from "../pieces/mapping";
import { laneToPiece } from "../song/lanes";
import { roundSec, secondsAtTick } from "../song/time";
import type { LaneId, Song, SongNote } from "../song/types";
import { parseSong } from "../song/validate";
import { songToScore } from "../song/toScore";
import type { Hand, PieceId, Score } from "../types/score";
import { COPY } from "./copy";
import type { Lesson, PatternCell, PatternLayer } from "./types";

const QUARTERS_PER_BAR = 4;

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
}): Song {
  const bars = Math.max(1, Math.round(input.bars));
  const song = emptySong({
    title: input.title,
    artist: input.artist ?? COPY.artist,
    bpm: input.bpm > 0 ? input.bpm : 60,
    numerator: QUARTERS_PER_BAR,
    denominator: 4,
  });
  const placed = new Map<string, SongNote>();
  for (const layer of input.layers) {
    for (let bar = 0; bar < bars; bar++) {
      if (layer.onlyBars && !layer.onlyBars.includes(bar)) continue;
      for (const cell of layer.cells) place(placed, song, bar, cell);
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
    numerator: QUARTERS_PER_BAR,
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
  });
}

function place(notes: Map<string, SongNote>, song: Song, bar: number, cell: PatternCell) {
  if (!Number.isFinite(cell.quarter) || cell.quarter < 0 || cell.quarter >= QUARTERS_PER_BAR) return;
  const tick = bar * barWidthTicks(song) + Math.round(cell.quarter * song.resolution);
  const velocity = velocityFor(cell.lane, cell.quarter, cell.velocity);
  const key = `${tick}:${cell.lane}`;
  const existing = notes.get(key);
  if (existing && existing.velocity >= velocity) return;
  notes.set(key, noteAt(song, tick, cell.lane, velocity, cell.hand));
}

function noteAt(song: Song, tick: number, lane: LaneId, velocity: number, hand?: Hand): SongNote {
  const note: SongNote = {
    tick,
    lane,
    velocity,
    time: roundSec(secondsAtTick(tick, song.resolution, song.tempo, song.offsetMs / 1000)),
  };
  if (isCymbalLane(lane)) note.flags = { cymbal: true };
  if (hand && lane !== "kick") note.hand = hand;
  return note;
}

function velocityFor(lane: LaneId, quarter: number, given?: number): number {
  if (given != null && Number.isFinite(given)) return clampVelocity(given);
  if (lane === "hihat") return Number.isInteger(quarter) ? 90 : 70;
  if (lane === "snare") return 112;
  if (lane === "kick") return 110;
  if (lane === "crash") return 118;
  return 104;
}

function clampVelocity(value: number): number {
  return Math.min(127, Math.max(1, Math.round(value)));
}
