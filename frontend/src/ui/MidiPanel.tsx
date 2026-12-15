import { PIECE_ORDER, PIECES } from "../pieces/mapping";
import type { MidiDevice } from "../input/InputHub";
import type { PieceId } from "../types/score";

const KEY_LABEL: Record<PieceId, string> = {
  kick: "Espaço",
  snare: "F ou D",
  hihat_closed: "J",
  hihat_open: "U",
  tom_high: "G",
  ride: "L",
  tom_mid: "H",
  crash: "I",
  tom_floor: "K",
};

type Props = {
  statusLabel: string;
  devices: MidiDevice[];
  selectedId: string;
  hitText: string;
  hitNonce: number;
  learnPiece: PieceId | null;
  notes: Record<string, number[]>;
  onSelect: (id: string) => void;
  onArm: (piece: PieceId | null) => void;
  onReset: () => void;
};

export function MidiPanel(props: Props) {
  return (
    <div className="midi-panel">
      <p className="import-hint">
        Preset <strong>Alesis Nitro Pro XL</strong>, com as notas GM que o preset não usa. Clique numa peça e bata no pad
        pra mapear. O teclado continua valendo mesmo sem o módulo.
      </p>
      <div className="midi-status-line">
        <span key={props.hitNonce} className={`midi-dot${props.statusLabel === "Conectado" ? " on" : ""}`} />
        <strong>{props.statusLabel}</strong>
        <span className="midi-hit">{props.hitText}</span>
      </div>
      <label className="midi-device">
        Entrada
        <select aria-label="Entrada MIDI" value={props.selectedId} onChange={(event) => props.onSelect(event.target.value)}>
          <option value="">— sem dispositivo —</option>
          {props.devices.map((device) => (
            <option key={device.id} value={device.id}>
              {device.name}
            </option>
          ))}
        </select>
      </label>
      <ul className="pad-list">
        {PIECE_ORDER.map((id) => {
          const piece = PIECES[id];
          const learning = props.learnPiece === id;
          const notes = props.notes[id] ?? [];
          return (
            <li key={id} className={learning ? "learning" : ""}>
              <span className="swatch" style={{ background: piece.color }} />
              <span className="pad-name">{piece.label}</span>
              <span className="pad-notes">{notes.length ? notes.join(", ") : "—"}</span>
              <span className="pad-key">{KEY_LABEL[id]}</span>
              <button type="button" className={`btn tiny${learning ? " active-mode" : ""}`} onClick={() => props.onArm(learning ? null : id)}>
                {learning ? "Bata no pad…" : "Mapear"}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="import-hint">Bate no pad pra mapear. A última nota fica salva neste navegador.</p>
      <button type="button" className="btn" onClick={props.onReset}>
        Restaurar Alesis Nitro Pro XL
      </button>
    </div>
  );
}
