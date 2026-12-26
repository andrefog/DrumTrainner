import type { PieceId } from "../types/score";
import { DEFAULT_COLORS } from "./colors";

export type PieceDef = {
  id: PieceId;
  label: string;
  midi: number[];
  keys: string[];
  color: string;
  lane: number;
  kind: "kick" | "pad" | "cymbal" | "cymbal_open" | "cymbal_pedal";
};

export const PIECES: Record<PieceId, PieceDef> = {
  kick: { id: "kick", label: "Bumbo", midi: [36, 35], keys: [" ", "Space"], color: DEFAULT_COLORS.kick, lane: -1, kind: "kick" },
  snare: { id: "snare", label: "Caixa", midi: [38, 40, 37], keys: ["f", "d"], color: DEFAULT_COLORS.snare, lane: 0, kind: "pad" },
  hihat_closed: { id: "hihat_closed", label: "Chimbal", midi: [42, 22, 23], keys: ["j"], color: DEFAULT_COLORS.hihat_closed, lane: 1, kind: "cymbal" },
  hihat_open: { id: "hihat_open", label: "Chimbal aberto", midi: [46, 26, 21], keys: ["u"], color: DEFAULT_COLORS.hihat_open, lane: 1, kind: "cymbal_open" },
  hihat_pedal: { id: "hihat_pedal", label: "Pedal do chimbal", midi: [44], keys: ["y"], color: DEFAULT_COLORS.hihat_pedal, lane: 1, kind: "cymbal_pedal" },
  tom_high: { id: "tom_high", label: "Tom 1", midi: [48, 50], keys: ["g"], color: DEFAULT_COLORS.tom_high, lane: 1, kind: "pad" },
  ride: { id: "ride", label: "Ride", midi: [51, 53, 59], keys: ["l"], color: DEFAULT_COLORS.ride, lane: 2, kind: "cymbal" },
  tom_mid: { id: "tom_mid", label: "Tom 2", midi: [45, 47], keys: ["h"], color: DEFAULT_COLORS.tom_mid, lane: 2, kind: "pad" },
  crash: { id: "crash", label: "Crash", midi: [49, 57, 55, 52], keys: ["i"], color: DEFAULT_COLORS.crash, lane: 3, kind: "cymbal" },
  tom_floor: { id: "tom_floor", label: "Surdo", midi: [43, 41, 58], keys: ["k"], color: DEFAULT_COLORS.tom_floor, lane: 3, kind: "pad" },
};

export const PIECE_ORDER: PieceId[] = [
  "kick",
  "snare",
  "hihat_closed",
  "hihat_open",
  "hihat_pedal",
  "tom_high",
  "ride",
  "tom_mid",
  "crash",
  "tom_floor",
];

export const LANE_COLORS = ["#ef4444", "#eab308", "#3b82f6", "#22c55e"];

export const MIDI_TO_PIECE: Record<number, PieceId> = {};
export const KEY_TO_PIECE: Record<string, PieceId> = {};

for (const p of Object.values(PIECES)) {
  for (const n of p.midi) MIDI_TO_PIECE[n] = p.id;
  for (const k of p.keys) KEY_TO_PIECE[k.toLowerCase()] = p.id;
}

export const PERFECT_MS = 45;
/** Adult Bom window (unified with `HIT_WINDOWS.adult.goodMs`). */
export const GOOD_MS = 100;
/** Adult Ruim window (unified with `HIT_WINDOWS.adult.poorMs`). */
export const POOR_MS = 160;
export const DEBOUNCE_MS = 28;
export const LOOKAHEAD_S = 0.12;
export const SCHEDULE_HZ = 40;
export const MIN_FUTURE_BARS = 6;
