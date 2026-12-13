import type { HudSnapshot } from "../engine/GameEngine";
import { PIECE_ORDER, PIECES } from "../pieces/mapping";
import type { PieceId } from "../types/score";

export function PieceFooter({
  hud,
  activePieces,
  onHit,
}: {
  hud: HudSnapshot;
  activePieces: readonly PieceId[];
  onHit: (id: PieceId) => void;
}) {
  return (
    <footer className="footer">
      {PIECE_ORDER.map((id) => {
        const piece = PIECES[id];
        const keyLabel = id === "kick" ? "Espaço" : piece.keys.filter((key) => key !== " ").map((key) => key.toUpperCase()).join("/");
        const notes = hud.midiNotes[id] ?? piece.midi;
        const enabled = activePieces.includes(id);
        return (
          <button
            key={id}
            type="button"
            className={`piece-btn${hud.flashPiece === id ? " flash" : ""}${enabled ? "" : " inactive"}`}
            style={{ color: piece.color }}
            onClick={() => onHit(id)}
          >
            <div className="swatch" style={{ background: piece.color }} />
            <div className="name">{piece.label}</div>
            <div className="keys">
              {keyLabel} · {notes.slice(0, 2).join("/")}
            </div>
          </button>
        );
      })}
    </footer>
  );
}
