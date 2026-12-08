import type { PieceId } from "../types/score";
import type { LaneId, NoteFlags } from "./types";
import { LANES } from "./types";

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
 * Player pieces. Open hi-hat is the only lane that splits into two pieces,
 * matching the existing closed/open chimbal gems.
 */
export function laneToPiece(lane: LaneId, flags?: NoteFlags): PieceId {
  switch (lane) {
    case "kick":
      return "kick";
    case "snare":
      return "snare";
    case "hihat":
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
