import type { PieceId } from "../types/score";
import type { LaneId, NoteFlags } from "./types";
import { LANES } from "./types";

/**
 * One General MIDI note per lane for export.
 * Open and pedal hi-hat use their own notes; every other flag stays on the lane note.
 * The importer's many-to-one table lives next to this and must accept these numbers.
 */
export const LANE_GM_NOTE: Record<LaneId, number> = {
  kick: 36,
  snare: 38,
  hihat: 42,
  tom_a: 48,
  tom_m: 47,
  surdo: 43,
  crash: 49,
  ride: 51,
};

export function laneMidiNote(lane: LaneId, flags?: NoteFlags): number {
  if (lane === "hihat" && flags?.pedal) return 44;
  if (lane === "hihat" && flags?.open) return 46;
  return LANE_GM_NOTE[lane];
}

/** Names shown in the importer, in highway order. */
export const LANE_LABELS: Record<LaneId, string> = {
  kick: "Kick (Bumbo)",
  snare: "Caixa",
  hihat: "Chimbal",
  tom_a: "Tom A",
  ride: "Ride",
  tom_m: "Tom M",
  crash: "Crash",
  surdo: "Surdo",
};

const LANE_ALIASES: Record<string, LaneId> = {
  kick: "kick",
  bumbo: "kick",
  "kick (bumbo)": "kick",
  snare: "snare",
  caixa: "snare",
  hihat: "hihat",
  "hi-hat": "hihat",
  chimbal: "hihat",
  tom_a: "tom_a",
  "tom a": "tom_a",
  toma: "tom_a",
  "tom agudo": "tom_a",
  tom_high: "tom_a",
  ride: "ride",
  tom_m: "tom_m",
  "tom m": "tom_m",
  tomm: "tom_m",
  "tom medio": "tom_m",
  "tom médio": "tom_m",
  tom_mid: "tom_m",
  crash: "crash",
  surdo: "surdo",
  "tom grave": "surdo",
  tom_floor: "surdo",
};

export function normalizeLane(value: string): LaneId | null {
  const key = value.trim().toLowerCase();
  return LANE_ALIASES[key] ?? null;
}

export function laneIndex(lane: LaneId): number {
  return LANES.indexOf(lane);
}

/**
 * Player pieces. Closed stick, open stick, and pedal chick are three gestures
 * on the one Chimbal lane.
 */
export function laneToPiece(lane: LaneId, flags?: NoteFlags): PieceId {
  switch (lane) {
    case "kick":
      return "kick";
    case "snare":
      return "snare";
    case "hihat":
      if (flags?.pedal) return "hihat_pedal";
      return flags?.open ? "hihat_open" : "hihat_closed";
    case "tom_a":
      return "tom_high";
    case "ride":
      return "ride";
    case "tom_m":
      return "tom_mid";
    case "crash":
      return "crash";
    case "surdo":
      return "tom_floor";
  }
}

/** Inverse of {@link laneToPiece}: player piece → song lane + hi-hat flags. */
export function pieceToLane(piece: PieceId): { lane: LaneId; flags?: NoteFlags } {
  switch (piece) {
    case "kick":
      return { lane: "kick" };
    case "snare":
      return { lane: "snare" };
    case "hihat_closed":
      return { lane: "hihat" };
    case "hihat_open":
      return { lane: "hihat", flags: { open: true } };
    case "hihat_pedal":
      return { lane: "hihat", flags: { pedal: true } };
    case "tom_high":
      return { lane: "tom_a" };
    case "ride":
      return { lane: "ride" };
    case "tom_mid":
      return { lane: "tom_m" };
    case "crash":
      return { lane: "crash" };
    case "tom_floor":
      return { lane: "surdo" };
  }
}
