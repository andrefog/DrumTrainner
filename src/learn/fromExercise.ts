import { isFootPiece } from "../notation/sticking";
import { pieceToLane } from "../song/lanes";
import { quartersPerBar } from "../song/time";
import type { Hand, Note, Score } from "../types/score";
import type { Exercise } from "../train/library/build";
import { coreExerciseById } from "../train/library/core";
import type { LessonChart, LessonMeter, PatternCell, PatternLayer } from "./types";

export type ExerciseChart = {
  chart: LessonChart;
  bars: number;
  meter: LessonMeter;
};

/** Turns one or more Treinos drills into a Learn pattern chart without copying note lists. */
export function chartFromExercises(ids: readonly string[]): ExerciseChart {
  if (!ids.length) throw new Error("Nenhum exercício de Treinos informado");
  const exercises = ids.map((id) => {
    const exercise = coreExerciseById(id);
    if (!exercise) throw new Error(`Exercício de Treinos ausente: ${id}`);
    return exercise;
  });
  const meter = exercises[0].meter;
  for (const exercise of exercises) {
    if (exercise.meter[0] !== meter[0] || exercise.meter[1] !== meter[1]) {
      throw new Error(`Métrica diferente ao juntar ${ids.join(", ")}`);
    }
  }
  const layers: PatternLayer[] = [];
  let barOffset = 0;
  for (const exercise of exercises) {
    const built = layersFromScore(exercise.score, meter);
    for (const layer of built.layers) {
      const onlyBars = (layer.onlyBars ?? []).map((bar) => bar + barOffset);
      layers.push({ cells: layer.cells, onlyBars });
    }
    barOffset += built.bars;
  }
  return {
    chart: { kind: "pattern", layers },
    bars: Math.max(1, barOffset),
    meter,
  };
}

export function layersFromScore(score: Score, meter: LessonMeter): { layers: PatternLayer[]; bars: number } {
  const span = quartersPerBar(meter[0], meter[1]);
  const byBar = new Map<number, PatternCell[]>();
  let lastBar = 0;
  for (const note of score.notes) {
    lastBar = Math.max(lastBar, note.bar);
    const cells = byBar.get(note.bar) ?? [];
    cells.push(cellFromNote(note, span));
    byBar.set(note.bar, cells);
  }
  const bars = Math.max(1, lastBar + 1, score.sections.reduce((max, section) => Math.max(max, section.startBar + section.barCount), 0));
  const layers: PatternLayer[] = [];
  for (let bar = 0; bar < bars; bar++) {
    const cells = byBar.get(bar);
    if (cells?.length) layers.push({ cells, onlyBars: [bar] });
  }
  return { layers, bars };
}

function cellFromNote(note: Note, span: number): PatternCell {
  const mapped = pieceToLane(note.piece);
  const quarter = Math.max(0, Math.min(span - 1e-6, note.t));
  const cell: PatternCell = {
    quarter,
    lane: mapped.lane,
    velocity: note.vel ?? 100,
  };
  if (mapped.flags) cell.flags = mapped.flags;
  const hand = stickingFor(note);
  if (hand) cell.hand = hand;
  if (note.graceHand && !isFootPiece(note.piece)) cell.graceHand = note.graceHand;
  if ((note.vel ?? 100) <= 52 && note.piece === "snare") {
    cell.flags = { ...(cell.flags ?? {}), ghost: true };
  }
  if ((note.vel ?? 100) >= 118 && note.piece !== "kick") {
    cell.flags = { ...(cell.flags ?? {}), accent: true };
  }
  return cell;
}

function stickingFor(note: Note): Hand | undefined {
  if (isFootPiece(note.piece)) return undefined;
  if (note.hand) return note.hand;
  if (note.piece === "snare" || note.piece === "tom_floor") return "L";
  return "R";
}

export function exerciseMeter(exercise: Exercise): LessonMeter {
  return exercise.meter;
}
