import { PIECE_ORDER } from "../pieces/mapping";
import type { PieceId } from "../types/score";

export type KitProfileId = "alesis-nitro-pro" | "alesis-nitro-pro-xl" | "generic";

export type KitProfile = {
  id: KitProfileId;
  label: string;
  /** Pads this kit can play. */
  pieces: readonly PieceId[];
  /**
   * Pads that stay out of the filter until the drummer hits them once.
   * The XL adds a tom and a crash on top of the Pro kit.
   */
  extra: readonly PieceId[];
};

const PRO_PIECES: readonly PieceId[] = [
  "kick",
  "snare",
  "hihat_closed",
  "hihat_open",
  "hihat_pedal",
  "tom_high",
  "tom_floor",
  "crash",
  "ride",
];

export const KIT_PROFILES: Record<KitProfileId, KitProfile> = {
  "alesis-nitro-pro": {
    id: "alesis-nitro-pro",
    label: "Alesis Nitro Pro",
    pieces: PRO_PIECES,
    extra: [],
  },
  "alesis-nitro-pro-xl": {
    id: "alesis-nitro-pro-xl",
    label: "Alesis Nitro Pro XL",
    pieces: [...PRO_PIECES, "tom_mid"],
    extra: ["tom_mid", "crash"],
  },
  generic: {
    id: "generic",
    label: "Kit genérico",
    pieces: PIECE_ORDER,
    extra: [],
  },
};

export type MidiIdentity = { name?: string | null; manufacturer?: string | null };

/** Pick a kit from the Web MIDI port name and manufacturer. The XL preset follows the same names. */
export function detectKitProfile(device: MidiIdentity): KitProfileId {
  const blob = `${device.manufacturer ?? ""} ${device.name ?? ""}`.toLowerCase();
  const alesis = blob.includes("alesis") || blob.includes("nitro");
  if (!alesis) return "generic";
  if (blob.includes("xl")) return "alesis-nitro-pro-xl";
  if (blob.includes("nitro")) return "alesis-nitro-pro";
  return "generic";
}

/** Pieces that start enabled. Extras wait for the first hit. */
export function initialPieces(profile: KitProfile): PieceId[] {
  const extra = new Set(profile.extra);
  const have = new Set(profile.pieces);
  return PIECE_ORDER.filter((id) => have.has(id) && !extra.has(id));
}

/**
 * Turn an extra pad on the first time it is hit.
 * Returns null when the filter should stay as it is.
 */
export function enableExtraPiece(
  active: readonly PieceId[],
  profile: KitProfile,
  hit: PieceId,
): PieceId[] | null {
  if (!profile.extra.includes(hit) || !profile.pieces.includes(hit) || active.includes(hit)) return null;
  const have = new Set(active);
  have.add(hit);
  return PIECE_ORDER.filter((id) => have.has(id));
}
