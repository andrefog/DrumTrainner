import type { KitProfileId } from "../input/kitProfile";
import { KIT_PROFILES } from "../input/kitProfile";
import { STICKER_PALETTE, duplicateColors, type PieceColors } from "../pieces/colors";
import { PIECE_ORDER, PIECES } from "../pieces/mapping";
import type { MidiDevice } from "../input/InputHub";
import type { PieceId } from "../types/score";
import { DrumPieceIcon } from "./DrumPieceIcon";

const KEY_LABEL: Record<PieceId, string> = {
  kick: "Espaço",
  snare: "F ou D",
  hihat_closed: "J",
  hihat_open: "U",
  hihat_pedal: "Y",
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
  profileId: KitProfileId | null;
  colors: PieceColors;
  activePieces: readonly PieceId[];
  onColor: (piece: PieceId, hex: string) => void;
  onResetColors: () => void;
  onSelect: (id: string) => void;
  onArm: (piece: PieceId | null) => void;
  onReset: () => void;
};

export function MidiPanel(props: Props) {
  const profile = props.profileId ? KIT_PROFILES[props.profileId] : null;
  const dupes = duplicateColors(props.colors, props.activePieces);
  return (
    <div className="midi-panel">
      <p className="import-hint">
        {profile ? (
          <>
            Kit detectado: <strong>{profile.label}</strong>.
            {props.profileId === "alesis-nitro-pro-xl" ? " O tom e o crash extras entram na primeira batida." : null}
          </>
        ) : (
          "Conecte o módulo. O Alesis Nitro Pro e o XL são reconhecidos pelo nome."
        )}{" "}
        Toque numa peça e bata no pad para mapear.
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
          const color = props.colors[id];
          return (
            <li key={id} className={learning ? "learning" : ""}>
              <span className="pad-icon">
                <DrumPieceIcon className="piece-art" piece={id} color={color} size={28} decorative />
              </span>
              <span className="pad-name">{piece.label}</span>
              <span className="pad-notes">{notes.length ? notes.join(", ") : "—"}</span>
              <span className="pad-key">{KEY_LABEL[id]}</span>
              <button type="button" className={`btn tiny${learning ? " active-mode" : ""}`} onClick={() => props.onArm(learning ? null : id)}>
                {learning ? "Bata no pad…" : "Mapear"}
              </button>
              <div className="sticker-row" role="group" aria-label={`Cor de ${piece.label}`}>
                {STICKER_PALETTE.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    className="sticker"
                    style={{ background: hex }}
                    aria-label={`${piece.label} ${hex}`}
                    aria-pressed={color === hex}
                    onClick={() => props.onColor(id, hex)}
                  />
                ))}
                <input
                  className="sticker-free"
                  type="color"
                  aria-label={`Cor livre de ${piece.label}`}
                  value={color}
                  onChange={(event) => props.onColor(id, event.target.value)}
                />
              </div>
            </li>
          );
        })}
      </ul>
      {dupes.length > 0 ? (
        <p className="color-warn" role="alert">
          Peças ativas com a mesma cor: {dupes.map((group) => group.map((id) => PIECES[id].label).join(" e ")).join(". ")}. Escolha adesivos diferentes.
        </p>
      ) : null}
      <p className="import-hint">Bate no pad pra mapear. A última nota fica salva neste navegador.</p>
      <button type="button" className="btn" onClick={props.onResetColors}>
        Restaurar cores
      </button>
      <button type="button" className="btn" onClick={props.onReset}>
        Restaurar Alesis Nitro Pro XL
      </button>
    </div>
  );
}
