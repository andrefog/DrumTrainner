import { PIECE_ORDER } from "../pieces/mapping";
import type { PieceId } from "../types/score";

export type PieceToggleCue = { readonly kind: "preview" | "mute"; readonly piece: PieceId };

/** Sound for one piece flipping on or off. Turning several pieces on at once stays quiet. */
export function pieceToggleCue(prev: readonly PieceId[], next: readonly PieceId[]): PieceToggleCue | null {
  const before = new Set(prev);
  const after = new Set(next);
  const on: PieceId[] = [];
  const off: PieceId[] = [];
  for (const id of PIECE_ORDER) {
    const was = before.has(id);
    const now = after.has(id);
    if (!was && now) on.push(id);
    else if (was && !now) off.push(id);
  }
  if (on.length === 1 && off.length === 0) return { kind: "preview", piece: on[0] };
  if (off.length === 1 && on.length === 0) return { kind: "mute", piece: off[0] };
  return null;
}

/** Pieces the drummer turned off stay off when an extra pad is hit. */
export function rememberHeldPieces(held: Set<PieceId>, prev: readonly PieceId[], next: readonly PieceId[]) {
  const before = new Set(prev);
  const after = new Set(next);
  for (const id of PIECE_ORDER) {
    if (before.has(id) && !after.has(id)) held.add(id);
    else if (!before.has(id) && after.has(id)) held.delete(id);
  }
}
