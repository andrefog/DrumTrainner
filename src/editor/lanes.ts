import type { LaneId } from "../song/types";

export type EditorLane = {
  id: LaneId;
  label: string;
  color: string;
  /** Tom/cymbal pair that shares a Clone Hero color. */
  partner: LaneId | null;
};

/** Grid order: kick, snare, hi-hat, toms, crash, ride. */
export const EDITOR_LANES: readonly EditorLane[] = [
  { id: "kick", label: "Bumbo", color: "#f97316", partner: null },
  { id: "snare", label: "Caixa", color: "#ef4444", partner: null },
  { id: "hihat", label: "Chimbal", color: "#eab308", partner: "tom_a" },
  { id: "tom_a", label: "Tom agudo", color: "#fb923c", partner: "hihat" },
  { id: "tom_m", label: "Tom médio", color: "#60a5fa", partner: "ride" },
  { id: "surdo", label: "Surdo", color: "#4ade80", partner: "crash" },
  { id: "crash", label: "Crash", color: "#22c55e", partner: "surdo" },
  { id: "ride", label: "Ride", color: "#3b82f6", partner: "tom_m" },
];

const BY_ID = new Map(EDITOR_LANES.map((lane) => [lane.id, lane]));

export function editorLane(id: LaneId): EditorLane {
  return BY_ID.get(id) ?? EDITOR_LANES[0];
}

export function partnerOf(id: LaneId): LaneId | null {
  return editorLane(id).partner;
}

export function isCymbalLane(id: LaneId): boolean {
  return id === "hihat" || id === "ride" || id === "crash";
}
