import type { PieceId } from "../types/score";
import { addNote, findNote } from "./editorOps";
import { beatInBarAt, stepsForBar, stepFromBeat } from "./timing";
import { isStudioVoice, type SongChart, type StudioVoiceId } from "./types";

export type RecordedHit = {
  absBeat: number;
  piece: PieceId;
  velocity: number;
};

export function pieceToStudioVoice(piece: PieceId): StudioVoiceId {
  if (isStudioVoice(piece)) return piece;
  return "hihat_closed";
}

/** Quantize live hits onto the chart grid. Existing notes are kept (overdub). */
export function quantizeRecordedHits(chart: SongChart, hits: readonly RecordedHit[]): SongChart {
  let next = chart;
  for (const hit of hits) {
    const located = beatInBarAt(next, hit.absBeat);
    const steps = stepsForBar(next, located.bar);
    const step = Math.max(0, Math.min(steps - 1, stepFromBeat(located.beat, next, located.bar)));
    const voice = pieceToStudioVoice(hit.piece);
    const velocity = Math.max(1, Math.min(127, Math.round(hit.velocity || 100)));
    const existing = findNote(next, located.bar, step, voice);
    if (existing) {
      next = {
        ...next,
        notes: next.notes.map((note) =>
          note === existing ? { ...note, velocity: Math.max(note.velocity, velocity) } : note,
        ),
      };
    } else {
      next = addNote(next, located.bar, step, voice, velocity);
    }
  }
  return next;
}
