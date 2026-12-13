import { useRef, useState } from "react";
import { PIECE_ORDER, PIECES } from "../pieces/mapping";
import { formatClock } from "../train/loop";
import { KIT_PRESETS, type KitPresetId } from "../train/pieces";
import { SPEED_PRESETS } from "../train/speed";
import type { PieceId } from "../types/score";

type Props = {
  speed: number;
  appliedSpeed: number;
  position: number;
  duration: number;
  loopA: number | null;
  loopB: number | null;
  loopOn: boolean;
  loopError: string;
  countIn: boolean;
  countInOnLoop: boolean;
  kit: KitPresetId;
  piecesOpen: boolean;
  activePieces: readonly PieceId[];
  midiLabel: string;
  midiLive: boolean;
  hitNonce: number;
  onSpeed: (rate: number) => void;
  onSeek: (sec: number) => void;
  onMarkA: () => void;
  onMarkB: () => void;
  onToggleLoop: () => void;
  onClearLoop: () => void;
  onCountIn: (on: boolean) => void;
  onCountInLoop: (on: boolean) => void;
  onKit: (id: Exclude<KitPresetId, "custom">) => void;
  onTogglePieces: () => void;
  onClosePieces: () => void;
  onTogglePiece: (id: PieceId) => void;
  onOpenMidi: () => void;
};

export function TrainingBar(props: Props) {
  const [drag, setDragState] = useState<number | null>(null);
  const dragRef = useRef<number | null>(null);
  const span = Math.max(props.duration, 0.01);
  const shown = drag ?? Math.min(span, Math.max(0, props.position));
  const adjusting = Math.round(props.speed * 100) !== Math.round(props.appliedSpeed * 100);
  const active = new Set(props.activePieces);

  function setDrag(value: number | null) {
    dragRef.current = value;
    setDragState(value);
  }

  function commit() {
    if (dragRef.current == null) return;
    props.onSeek(dragRef.current);
    setDrag(null);
  }

  return (
    <div className="trainbar" aria-label="Treino">
      <div className="train-row">
        <strong>Velocidade</strong>
        <div className="mode-group" role="group" aria-label="Presets de velocidade">
          {SPEED_PRESETS.map((rate) => (
            <button
              key={rate}
              type="button"
              className={`btn tiny${Math.abs(props.speed - rate) < 0.001 ? " active-mode" : ""}`}
              onClick={() => props.onSpeed(rate)}
            >
              {Math.round(rate * 100)}%
            </button>
          ))}
        </div>
        <input
          type="range"
          min={0.5}
          max={1}
          step={0.01}
          value={props.speed}
          aria-label="Velocidade da música"
          onChange={(event) => props.onSpeed(Number(event.target.value))}
        />
        <span className="val">{adjusting ? "ajustando…" : `${Math.round(props.appliedSpeed * 100)}%`}</span>

        <strong className="train-split">Trecho</strong>
        <button type="button" className="btn tiny" onClick={props.onMarkA}>
          Marcar A
        </button>
        <button type="button" className="btn tiny" onClick={props.onMarkB}>
          Marcar B
        </button>
        <button
          type="button"
          className={`btn tiny${props.loopOn ? " active-mode" : ""}`}
          aria-pressed={props.loopOn}
          onClick={props.onToggleLoop}
        >
          Ativar loop
        </button>
        <button type="button" className="btn tiny" onClick={props.onClearLoop}>
          Limpar A–B
        </button>
        <span className="loop-flags">
          A {props.loopA == null ? "—" : formatClock(props.loopA)} · B {props.loopB == null ? "—" : formatClock(props.loopB)}
        </span>
      </div>

      <div className="train-row">
        <input
          className="timeline"
          type="range"
          min={0}
          max={span}
          step={0.01}
          value={shown}
          aria-label="Posição na música"
          onPointerDown={() => setDrag(shown)}
          onChange={(event) => setDrag(Number(event.target.value))}
          onPointerUp={commit}
          onKeyUp={commit}
          onLostPointerCapture={commit}
        />
        <span className="val">
          {formatClock(shown)} / {formatClock(span)}
        </span>
        <label className="stem-toggle">
          <input type="checkbox" checked={props.countIn} onChange={(event) => props.onCountIn(event.target.checked)} /> Contagem
        </label>
        <label className="stem-toggle" title="Toca 1 · 2 · 3 · 4 de novo cada vez que o trecho A–B recomeça">
          <input
            type="checkbox"
            checked={props.countInOnLoop}
            onChange={(event) => props.onCountInLoop(event.target.checked)}
          />{" "}
          Ao repetir
        </label>
        <label>
          Peças
          <select
            aria-label="Filtro de peças"
            value={props.kit}
            onChange={(event) => {
              const id = event.target.value;
              if (id !== "custom") props.onKit(id as Exclude<KitPresetId, "custom">);
            }}
          >
            {KIT_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
            <option value="custom">Personalizado</option>
          </select>
        </label>
        <div className="band-menu">
          <button type="button" className="btn tiny" aria-expanded={props.piecesOpen} onClick={props.onTogglePieces}>
            Peças
          </button>
          {props.piecesOpen && (
            <div className="band-pop piece-pop" role="group" aria-label="Peças ativas">
              {PIECE_ORDER.map((id) => (
                <label key={id}>
                  <input type="checkbox" checked={active.has(id)} onChange={() => props.onTogglePiece(id)} /> {PIECES[id].label}
                </label>
              ))}
              <button type="button" className="btn tiny" onClick={props.onClosePieces}>
                Fechar
              </button>
            </div>
          )}
        </div>
        <button type="button" className="btn tiny midi-status" onClick={props.onOpenMidi}>
          <span key={props.hitNonce} className={`midi-dot${props.midiLive ? " on" : ""}`} />
          MIDI: {props.midiLabel}
        </button>
        {props.loopError ? <span className="sync-note">{props.loopError}</span> : null}
      </div>
    </div>
  );
}
