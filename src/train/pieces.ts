import { PIECE_ORDER } from "../pieces/mapping";
import type { PieceId } from "../types/score";

export type KitPresetId = "full" | "kick-snare" | "kick-hat" | "custom";

export const KIT_PRESETS: { id: Exclude<KitPresetId, "custom">; label: string; pieces: PieceId[] }[] = [
  { id: "full", label: "Kit completo", pieces: [...PIECE_ORDER] },
  { id: "kick-snare", label: "Só bumbo e caixa", pieces: ["kick", "snare"] },
  {
    id: "kick-hat",
    label: "Bumbo, caixa e chimbal",
    pieces: ["kick", "snare", "hihat_closed", "hihat_open", "hihat_pedal"],
  },
];

export function piecesForPreset(id: Exclude<KitPresetId, "custom">): PieceId[] {
  const found = KIT_PRESETS.find((preset) => preset.id === id);
  return found ? [...found.pieces] : [...PIECE_ORDER];
}

export function matchingPreset(active: readonly PieceId[]): KitPresetId {
  const set = new Set(active);
  for (const preset of KIT_PRESETS) {
    if (preset.pieces.length === set.size && preset.pieces.every((piece) => set.has(piece))) return preset.id;
  }
  return "custom";
}

export function togglePiece(active: readonly PieceId[], piece: PieceId): PieceId[] {
  const set = new Set(active);
  if (set.has(piece)) set.delete(piece);
  else set.add(piece);
  return PIECE_ORDER.filter((id) => set.has(id));
}

export function isPieceEnabled(active: readonly PieceId[], piece: PieceId): boolean {
  return active.includes(piece);
}
