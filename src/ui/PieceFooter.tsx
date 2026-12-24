import { memo, useMemo, type CSSProperties } from "react";
import { LANE_ORDER } from "../render/laneLayout";
import { PIECES } from "../pieces/mapping";
import type { PieceColors } from "../pieces/colors";
import type { PieceId } from "../types/score";
import { DrumPieceIcon } from "./DrumPieceIcon";

/** Fixed dock order. The pedal chick shares the Chimbal card, so it has no slot of its own. */
const DOCK_SLOTS: readonly PieceId[] = LANE_ORDER.filter((id) => id !== "hihat_pedal");

export const PieceFooter = memo(function PieceFooter({
  flashPiece,
  colors,
  activePieces,
  onToggle,
  onEnableAll,
  slots = DOCK_SLOTS,
  orientation = "row",
  showEye = true,
  className = "",
}: {
  flashPiece: PieceId | null;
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
  const active = useMemo(() => new Set(activePieces), [activePieces]);
  const disabledCount = useMemo(
    () => DOCK_SLOTS.reduce((count, id) => count + (active.has(id) ? 0 : 1), 0),
    [active],
  );
  const orient = orientation === "column" ? " is-column" : "";
  return (
    <footer className={`piece-dock${orient}${className ? ` ${className}` : ""}`} data-dock="pieces" data-lanes={slots.length} data-orient={orientation}>
      {showEye && disabledCount > 0 ? (
        <button
          type="button"
          className="dock-eye candy-btn"
          data-screen="enable-all"
          aria-label={`Reativar todas as peças, ${disabledCount} ${disabledCount === 1 ? "desligada" : "desligadas"}`}
          title="Religar todas as peças"
          onClick={onEnableAll}
        >
          <EyeIcon />
          <span className="dock-eye-count">{disabledCount}</span>
        </button>
      ) : null}
      {slots.map((id) => {
        const isHit =
          flashPiece === id ||
          (id === "hihat_closed" && (flashPiece === "hihat_open" || flashPiece === "hihat_pedal"));
        return (
          <PieceCard
            key={id}
            id={id}
            color={colors[id]}
            enabled={active.has(id)}
            isHit={isHit}
            onToggle={onToggle}
          />
        );
      })}
    </footer>
  );
});

const PieceCard = memo(function PieceCard({
  id,
  color,
  enabled,
  isHit,
  onToggle,
}: {
  id: PieceId;
  color: string;
  enabled: boolean;
  isHit: boolean;
  onToggle: (id: PieceId) => void;
}) {
  const piece = PIECES[id];
  return (
    <button
      type="button"
      className={`piece-btn${isHit ? " flash" : ""}${enabled ? "" : " is-off dock-card-muted"}`}
      style={{ "--piece-color": color } as CSSProperties}
      data-piece={id}
      data-on={enabled ? "1" : "0"}
      data-hit={isHit ? "true" : "false"}
      aria-pressed={enabled}
      aria-label={`${piece.label}, ${enabled ? "ligada" : "desligada"}`}
      title={piece.label}
      onClick={() => onToggle(id)}
    >
      {enabled ? null : <MuteMark />}
      <span className="piece-art-wrap">
        <DrumPieceIcon className="piece-art" piece={id} color={color} size={52} decorative />
      </span>
      <span className="name label-stroke-sm">{piece.label}</span>
    </button>
  );
});

function EyeIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 12C4.5 7.5 8 5 12 5C16 5 19.5 7.5 22 12C19.5 16.5 16 19 12 19C8 19 4.5 16.5 2 12Z" />
      <circle cx="12" cy="12" r="3" fill="currentColor" />
    </svg>
  );
}

function MuteMark() {
  return (
    <span className="dock-mute" aria-hidden="true">
      <svg viewBox="0 0 16 16" width="10" height="10" fill="none" stroke="#FFFFFF" strokeWidth="2.3" strokeLinecap="round">
        <line x1="3" y1="3" x2="13" y2="13" />
        <line x1="13" y1="3" x2="3" y2="13" />
      </svg>
    </span>
  );
}
