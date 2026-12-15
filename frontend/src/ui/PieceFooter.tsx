import type { HudSnapshot } from "../engine/GameEngine";
import { PIECES } from "../pieces/mapping";
import type { PieceColors } from "../pieces/colors";
import type { PieceId } from "../types/score";
import { PieceIcon } from "./PieceIcon";

export function PieceFooter({
  hud,
  lanes,
  colors,
  activePieces,
  hints,
  onHit,
}: {
  hud: HudSnapshot;
  lanes: readonly PieceId[];
  colors: PieceColors;
  activePieces: readonly PieceId[];
  hints: Partial<Record<PieceId, string>>;
  onHit: (id: PieceId) => void;
}) {
  return (
    <footer className="footer" data-lanes={lanes.length}>
      {lanes.map((id) => {
        const piece = PIECES[id];
        const enabled = activePieces.includes(id);
        const color = colors[id];
        const hint = hints[id] ?? "";
        return (
          <button
            key={id}
            type="button"
            className={`piece-btn${hud.flashPiece === id ? " flash" : ""}${enabled ? "" : " inactive"}`}
            style={{ color, borderColor: color }}
            title={piece.label}
            onClick={() => onHit(id)}
          >
            <PieceIcon id={id} size={28} />
            <div className="name">{piece.label}</div>
            {hint ? <div className="keys">{hint}</div> : null}
          </button>
        );
      })}
    </footer>
  );
}
