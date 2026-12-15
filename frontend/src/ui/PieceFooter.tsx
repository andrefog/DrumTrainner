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
  pro,
  onHit,
}: {
  hud: HudSnapshot;
  lanes: readonly PieceId[];
  colors: PieceColors;
  activePieces: readonly PieceId[];
  pro: boolean;
  onHit: (id: PieceId) => void;
}) {
  return (
    <footer className="footer" data-lanes={lanes.length}>
      {lanes.map((id) => {
        const piece = PIECES[id];
        const keyLabel = id === "kick" ? "Espaço" : piece.keys.filter((key) => key !== " ").map((key) => key.toUpperCase()).join("/");
        const notes = hud.midiNotes[id] ?? piece.midi;
        const enabled = activePieces.includes(id);
        const color = colors[id];
        return (
          <button
            key={id}
            type="button"
            className={`piece-btn${hud.flashPiece === id ? " flash" : ""}${enabled ? "" : " inactive"}`}
            style={{ color, borderColor: color }}
            title={`${piece.label}. Tecla ${keyLabel}. MIDI ${notes.slice(0, 2).join("/")}`}
            onClick={() => onHit(id)}
          >
            <PieceIcon id={id} size={28} />
            <div className="name">{piece.label}</div>
            {pro ? (
              <div className="keys">
                {keyLabel} · {notes.slice(0, 2).join("/")}
              </div>
            ) : null}
          </button>
        );
      })}
    </footer>
  );
}
