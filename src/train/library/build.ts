import { isFootPiece } from "../../notation/sticking";
import { quartersPerBar } from "../../song/time";
import type { Hand, Note, PieceId, Score, SectionKind } from "../../types/score";

export type ExerciseCategory = "grooves" | "fills" | "rudiments" | "feet" | "songs";
export type ExerciseLevel = "Fácil" | "Médio" | "Difícil";
export type MusicalMeter = readonly [number, number];

export type Exercise = {
  id: string;
  category: ExerciseCategory;
  level: ExerciseLevel;
  title: string;
  badge: string;
  meter: MusicalMeter;
  meterLabel: string;
  score: Score;
};

export function starsFor(level: ExerciseLevel): 1 | 2 | 3 {
  if (level === "Fácil") return 1;
  if (level === "Médio") return 2;
  return 3;
}

export function hit(
  bar: number,
  t: number,
  piece: PieceId,
  vel = 100,
  hand?: Hand,
  graceHand?: Hand,
): Note {
  const foot = isFootPiece(piece);
  const note: Note = { bar, t: Math.round(t * 1000) / 1000, piece, vel };
  if (!foot && hand) {
    note.hand = hand;
    note.stickingOrigin = "explicit";
    if (graceHand) note.graceHand = graceHand;
  }
  return note;
}

/** Even steps across one bar, measured in quarter notes. */
export function steps(
  bar: number,
  piece: PieceId,
  step: number,
  span: number,
  vel: number | ((index: number) => number) = 100,
  hand?: Hand | ((index: number) => Hand | undefined),
): Note[] {
  const notes: Note[] = [];
  let index = 0;
  for (let t = 0; t < span - 1e-6; t += step) {
    const resolvedHand = typeof hand === "function" ? hand(index) : hand;
    notes.push(hit(bar, t, piece, typeof vel === "function" ? vel(index) : vel, resolvedHand));
    index += 1;
  }
  return notes;
}

/** Shuffle 8ths: a long note on the beat and a short note two thirds later. */
export function swing(bar: number, piece: PieceId, beats: number, vel = 90, hand?: Hand): Note[] {
  const notes: Note[] = [];
  for (let beat = 0; beat < beats; beat += 1) {
    notes.push(hit(bar, beat, piece, vel, hand));
    notes.push(hit(bar, beat + 2 / 3, piece, vel - 16, hand));
  }
  return notes;
}

export function makeExercise(input: {
  id: string;
  category: ExerciseCategory;
  level: ExerciseLevel;
  title: string;
  badge: string;
  bpm: number;
  meter: MusicalMeter;
  notes: Note[];
  section: string;
  kind?: SectionKind;
}): Exercise {
  const quarters = quartersPerBar(input.meter[0], input.meter[1]);
  const lastBar = input.notes.reduce((max, note) => Math.max(max, note.bar), 0);
  return {
    id: input.id,
    category: input.category,
    level: input.level,
    title: input.title,
    badge: input.badge,
    meter: input.meter,
    meterLabel: `${input.meter[0]}/${input.meter[1]}`,
    score: {
      version: 1,
      title: input.title,
      bpm: input.bpm,
      timeSignature: [quarters, 4],
      audio: { drums: null, backing: null },
      sections: [
        {
          id: input.id,
          name: input.section,
          startBar: 0,
          barCount: Math.max(1, lastBar + 1),
          kind: input.kind ?? (input.category === "fills" ? "fill" : "groove"),
        },
      ],
      notes: input.notes,
    },
  };
}
