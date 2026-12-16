import type { CSSProperties } from "react";
import type { HudSnapshot } from "../engine/GameEngine";
import { LANE_ORDER } from "../render/laneLayout";
import { PIECES } from "../pieces/mapping";
import type { PieceColors } from "../pieces/colors";
import type { PieceId } from "../types/score";
import { DrumPieceIcon } from "./DrumPieceIcon";

/** Fixed dock order. The pedal chick shares the Chimbal card, so it has no slot of its own. */
const DOCK_SLOTS: readonly PieceId[] = LANE_ORDER.filter((id) => id !== "hihat_pedal");

export function PieceFooter({
  hud,
  colors,
  activePieces,
  onToggle,
  onEnableAll,
  slots = DOCK_SLOTS,
  orientation = "row",
  showEye = true,
  className = "",
}: {
  hud: HudSnapshot;
  colors: PieceColors;
  activePieces: readonly PieceId[];
  onToggle: (id: PieceId) => void;
  onEnableAll: () => void;
  /** Pieces to show, in order. Defaults to the full dock. */
  slots?: readonly PieceId[];
  /** Row is the bottom dock. Column stands beside the 2D lanes. */
  orientation?: "row" | "column";
  /** The eye that turns every piece back on. One dock should own it. */
  showEye?: boolean;
  className?: string;
}) {
  const active = new Set(activePieces);
  const disabledCount = DOCK_SLOTS.reduce((count, id) => count + (active.has(id) ? 0 : 1), 0);
  const orient = orientation === "column" ? " is-column" : "";
  return (
    <footer className={`piece-dock${orient}${className ? ` ${className}` : ""}`} data-dock="pieces" data-lanes={slots.length} data-orient={orientation}>
      {showEye && disabledCount > 0 ? (
        <button
          type="button"
          className="dock-eye"
          data-screen="enable-all"
          aria-label={`Reativar todas as peças, ${disabledCount} ${disabledCount === 1 ? "desligada" : "desligadas"}`}
          onClick={onEnableAll}
        >
          <EyeIcon />
          <span className="dock-eye-count">{disabledCount}</span>
        </button>
      ) : null}
      {slots.map((id) => {
        const piece = PIECES[id];
        const enabled = active.has(id);
        const color = colors[id];
        return (
          <button
            key={id}
            type="button"
            className={`piece-btn${hud.flashPiece === id ? " flash" : ""}${enabled ? "" : " is-off"}`}
            style={{ "--piece-color": color } as CSSProperties}
            data-piece={id}
            data-on={enabled ? "1" : "0"}
            aria-pressed={enabled}
            aria-label={`${piece.label}, ${enabled ? "ligada" : "desligada"}`}
            title={piece.label}
            onClick={() => onToggle(id)}
          >
            <DrumPieceIcon className="piece-art" piece={id} color={color} size={56} decorative />
            <span className="name">{piece.label}</span>
            {enabled ? null : <MuteMark />}
          </button>
        );
      })}
    </footer>
  );
}

function EyeIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z" fill="none" stroke="currentColor" strokeWidth="2" />
      <circle cx="12" cy="12" r="2.5" fill="currentColor" />
    </svg>
  );
}

function MuteMark() {
  return (
    <svg className="dock-mute" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
      <path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z" fill="currentColor" />
      <path d="M16 9.5l5 5M21 9.5l-5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
