import type { PieceId } from "../types/score";

/**
 * Bold silhouettes in a 64×64 box. The same paths feed the React icons
 * and the highway sprites, so each piece has one drawing.
 */
export const PIECE_ART: Record<PieceId, readonly string[]> = {
  kick: [
    "M8 26a24 24 0 1 0 48 0a24 24 0 1 0-48 0zM22 22a10 10 0 1 0 20 0a10 10 0 1 0-20 0z",
    "M16 48h32v8H16z",
  ],
  snare: [
    "M8 16h48v24H8zM8 16a24 8 0 1 0 48 0a24 8 0 1 0-48 0zM18 22a14 4 0 1 0 28 0a14 4 0 1 0-28 0z",
    "M18 44h6v12h-6zM29 44h6v12h-6zM40 44h6v12h-6z",
  ],
  hihat_closed: [
    "M4 20h56a7 7 0 0 1 0 14H4a7 7 0 0 1 0-14z",
    "M8 36h48a5 5 0 0 1 0 10H8a5 5 0 0 1 0-10z",
    "M29 46h6v12h-6z",
  ],
  hihat_open: [
    "M4 6h56a7 7 0 0 1 0 14H4a7 7 0 0 1 0-14z",
    "M8 42h48a5 5 0 0 1 0 10H8a5 5 0 0 1 0-10z",
    "M29 28h6v14h-6z",
  ],
  hihat_pedal: [
    "M4 20h56a7 7 0 0 1 0 14H4a7 7 0 0 1 0-14z",
    "M8 36h48a5 5 0 0 1 0 10H8a5 5 0 0 1 0-10z",
    "M29 46h6v12h-6z",
    "M22 58h20v6H22z",
  ],
  tom_high: ["M16 10a16 16 0 1 0 32 0a16 16 0 1 0-32 0zM24 16a8 8 0 1 0 16 0a8 8 0 1 0-16 0z"],
  tom_mid: ["M10 8a22 22 0 1 0 44 0a22 22 0 1 0-44 0zM22 16a10 10 0 1 0 20 0a10 10 0 1 0-20 0z"],
  tom_floor: [
    "M6 6a26 26 0 1 0 52 0a26 26 0 1 0-52 0zM20 16a12 12 0 1 0 24 0a12 12 0 1 0-24 0z",
    "M14 50h6v10h-6zM44 50h6v10h-6z",
  ],
  crash: [
    "M2 36a30 14 0 1 0 60 0a30 14 0 1 0-60 0z",
    "M44 6l10 16H34z",
  ],
  ride: ["M2 34a30 13 0 1 0 60 0a30 13 0 1 0-60 0zM26 30a6 6 0 1 0 12 0a6 6 0 1 0-12 0z"],
};

/** Staff step in gap units. 0 is the top line. The kick sits below the staff. */
export const SHEET_STEP: Record<string, number> = {
  crash: -1,
  hihat_closed: -0.5,
  hihat_open: -0.5,
  hihat_pedal: -0.5,
  ride: 0,
  tom_high: 1,
  tom_mid: 2,
  snare: 2.5,
  tom_floor: 3.5,
  kick: 5,
};

export function isCymbalPiece(piece: string): boolean {
  return piece === "crash" || piece === "ride" || piece.includes("hihat");
}
