import { useState } from "react";
import { bindingLabel, type BindingBook } from "../input/bindings";
import type { MidiDevice } from "../input/InputHub";
import { STICKER_PALETTE, type PieceColors } from "../pieces/colors";
import { PIECE_ORDER, PIECES } from "../pieces/mapping";
import type { PieceId } from "../types/score";
import { Modal } from "./Modal";

export function MappingDialog({
  devices,
  selectedId,
  learnPiece,
  book,
  colors,
  onSelect,
  onArm,
  onRemove,
  onColor,
  onResetColors,
  onResetMap,
  onClose,
}: {
  devices: MidiDevice[];
  selectedId: string;
  learnPiece: PieceId | null;
  book: BindingBook;
  colors: PieceColors;
  onSelect: (id: string) => void;
  onArm: (piece: PieceId | null) => void;
  onRemove: (piece: PieceId, index: number) => void;
  onColor: (piece: PieceId, hex: string) => void;
  onResetColors: () => void;
  onResetMap: () => void;
  onClose: () => void;
}) {
  const [colorFor, setColorFor] = useState<PieceId | null>(null);
  return (
    <Modal title="Dispositivo" onClose={onClose}>
      <div className="map-screen" data-screen="mapping">
        <p>Conecte o módulo.</p>
        <p>Aperte mapear e depois bata no pad ou pressione um botão para mapear.</p>
        <label className="midi-device">
          Dispositivo MIDI externo
          <select aria-label="Dispositivo MIDI externo" value={selectedId} onChange={(event) => onSelect(event.target.value)}>
            <option value="">— sem dispositivo —</option>
            {devices.map((device) => (
              <option key={device.id} value={device.id}>
                {device.name}
              </option>
            ))}
          </select>
        </label>
        <ul className="map-list">
          {PIECE_ORDER.map((id) => {
            const piece = PIECES[id];
            const learning = learnPiece === id;
            return (
              <li key={id}>
                <button
                  type="button"
                  className="color-dot"
                  style={{ background: colors[id] }}
                  aria-label={`Cor de ${piece.label}`}
                  onClick={() => setColorFor((current) => (current === id ? null : id))}
                />
                {colorFor === id ? (
                  <div className="color-pop" role="dialog" aria-label={`Escolher cor de ${piece.label}`}>
                    {STICKER_PALETTE.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        className="sticker"
                        style={{ background: hex }}
                        aria-label={hex}
                        onClick={() => {
                          onColor(id, hex);
                          setColorFor(null);
                        }}
                      />
                    ))}
                  </div>
                ) : null}
                <span className="pad-name">{piece.label}</span>
                <span className="bind-chips">
                  {book[id].map((binding, index) => (
                    <button key={`${bindingLabel(binding)}-${index}`} type="button" className="chip" onClick={() => onRemove(id, index)}>
                      {bindingLabel(binding)} ×
                    </button>
                  ))}
                </span>
                <button type="button" className={`btn tiny${learning ? " active-mode" : ""}`} onClick={() => onArm(learning ? null : id)}>
                  {learning ? "Aguardando…" : "Mapear"}
                </button>
              </li>
            );
          })}
        </ul>
        <div className="who-actions">
          <button type="button" className="btn" onClick={onResetColors}>Restaurar cores</button>
          <button type="button" className="btn" onClick={onResetMap}>Restaurar mapeamento</button>
        </div>
      </div>
    </Modal>
  );
}
