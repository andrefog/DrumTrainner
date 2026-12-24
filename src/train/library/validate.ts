import { PIECE_ORDER } from "../../pieces/mapping";
import { quartersPerBar } from "../../song/time";
import type { Exercise } from "./build";

/** Problems that would keep an exercise off the highway. Empty means it can play. */
export function exerciseProblems(exercise: Exercise): string[] {
  const problems: string[] = [];
  const score = exercise.score;
  const quarters = quartersPerBar(exercise.meter[0], exercise.meter[1]);
  const known = new Set<string>(PIECE_ORDER);
  if (score.version !== 1) problems.push(`${exercise.id}: version`);
  if (!(score.bpm > 0)) problems.push(`${exercise.id}: bpm`);
  if (score.timeSignature[0] !== quarters || score.timeSignature[1] !== 4) {
    problems.push(`${exercise.id}: meter`);
  }
  if (score.notes.length === 0) problems.push(`${exercise.id}: empty`);
  const span = score.sections.reduce((max, section) => Math.max(max, section.startBar + section.barCount), 0);
  for (const note of score.notes) {
    if (!known.has(note.piece)) problems.push(`${exercise.id}: piece ${note.piece}`);
    if (!(note.t >= 0) || note.t >= quarters - 1e-9) problems.push(`${exercise.id}: t ${note.t}`);
    if (note.bar < 0 || note.bar >= span) problems.push(`${exercise.id}: bar ${note.bar}`);
  }
  return problems;
}
