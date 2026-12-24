import type { PieceId, Score } from "../../types/score";

/** Pieces whose notes sit on this musical beat, for the pad glow. */
export function glowingPieces(score: Score, beat: number, windowBeats = 0.18): PieceId[] {
  if (!Number.isFinite(beat)) return [];
  const perBar = score.timeSignature[0] > 0 ? score.timeSignature[0] : 4;
  const found: PieceId[] = [];
  for (const note of score.notes) {
    const at = note.bar * perBar + note.t;
    if (Math.abs(at - beat) > windowBeats) continue;
    if (!found.includes(note.piece)) found.push(note.piece);
  }
  return found;
}
