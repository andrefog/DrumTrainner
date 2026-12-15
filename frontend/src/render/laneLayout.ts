import type { PieceId } from "../types/score";

/**
 * Fixed left-to-right order: kick, snare, hi-hat, toms from high to low, then cymbals.
 * A piece keeps this slot no matter how many lanes are on screen.
 */
export const LANE_ORDER: readonly PieceId[] = [
  "kick",
  "snare",
  "hihat_closed",
  "hihat_open",
  "tom_high",
  "tom_mid",
  "tom_floor",
  "ride",
  "crash",
];

export type LaneLayoutMode = "song" | "kit";

const KNOWN = new Set<string>(LANE_ORDER);

/** Pieces that actually occur in a chart, in lane order. */
export function piecesInScore(notes: readonly { piece: string }[]): PieceId[] {
  const found = new Set<PieceId>();
  for (const note of notes) {
    if (KNOWN.has(note.piece)) found.add(note.piece as PieceId);
  }
  return LANE_ORDER.filter((id) => found.has(id));
}

/**
 * Lanes to draw.
 * "song" keeps only pieces the chart uses that the piece filter still allows.
 * "kit" keeps every pad of the configured kit, even when a piece is filtered off.
 */
export function visibleLanes(args: {
  mode: LaneLayoutMode;
  songPieces: readonly PieceId[];
  kitPieces: readonly PieceId[];
  enabled: readonly PieceId[];
}): PieceId[] {
  if (args.mode === "kit") {
    const kit = new Set(args.kitPieces);
    return LANE_ORDER.filter((id) => kit.has(id));
  }
  const used = new Set(args.songPieces);
  const enabled = new Set(args.enabled);
  return LANE_ORDER.filter((id) => used.has(id) && enabled.has(id));
}
