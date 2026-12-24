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
  "hihat_pedal",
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
 * "song" keeps every piece the chart uses. Turning a piece off fades its notes
 * in place; it does not drop the lane.
 * "kit" keeps every pad of the configured kit.
 */
/** Open and pedal hi-hat travel on the closed Chimbal lane. */
export function chimbalLane(piece: PieceId): PieceId {
  return piece === "hihat_open" || piece === "hihat_pedal" ? "hihat_closed" : piece;
}

/** 2D and 3D draw every hi-hat gesture on the closed hi-hat lane. */
export function foldOpenHihat(lanes: readonly PieceId[]): PieceId[] {
  const folded: PieceId[] = [];
  const seen = new Set<PieceId>();
  for (const id of lanes) {
    const key = chimbalLane(id);
    if (seen.has(key)) continue;
    seen.add(key);
    folded.push(key);
  }
  return folded;
}

export function visibleLanes(args: {
  mode: LaneLayoutMode;
  songPieces: readonly PieceId[];
  kitPieces: readonly PieceId[];
}): PieceId[] {
  if (args.mode === "kit") {
    const kit = new Set(args.kitPieces);
    return LANE_ORDER.filter((id) => kit.has(id));
  }
  const used = new Set(args.songPieces);
  return LANE_ORDER.filter((id) => used.has(id));
}
