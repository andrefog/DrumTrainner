import type { PieceColors } from "../pieces/colors";
import { PIECE_ORDER, PIECES } from "../pieces/mapping";
import { piecesForPreset, togglePiece } from "../train/pieces";
import type { PieceId } from "../types/score";
import { DrumPieceIcon } from "./DrumPieceIcon";

export function KitPanel({
  active,
  colors,
  warning,
  onChange,
  onDismiss,
}: {
  active: readonly PieceId[];
  colors: PieceColors;
  warning: boolean;
  onChange: (next: PieceId[]) => void;
  onDismiss: () => void;
}) {
  const enabled = new Set(active);
  return (
    <div className="drawer-body" aria-label="Kit">
      <h2>Kit</h2>
      <button type="button" className="btn" onClick={() => onChange(piecesForPreset("full"))}>
        Kit completo
      </button>
      <ul className="kit-list">
        {PIECE_ORDER.filter((id) => id !== "hihat_pedal").map((id) => (
          <li key={id}>
            <label className="touch-check">
              <input type="checkbox" checked={enabled.has(id)} onChange={() => onChange(togglePiece(active, id))} />
              <DrumPieceIcon className="piece-art" piece={id} color={colors[id]} size={28} decorative />
              {PIECES[id].label}
            </label>
          </li>
        ))}
      </ul>
      {warning ? (
        <p className="color-warn" role="alert">
          O áudio não toca com peças desmarcadas. A música passa a sair só nas peças escolhidas.
          <button type="button" className="btn tiny" onClick={onDismiss}>Entendi</button>
        </p>
      ) : null}
    </div>
  );
}
