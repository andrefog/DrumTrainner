import { useRef } from "react";
import { editorLane } from "../../editor/lanes";
import type { LaneId } from "../../song/types";

export function NoteTools({
  lane,
  velocity,
  accent,
  ghost,
  open,
  partnerLabel,
  onVelocity,
  onAccent,
  onGhost,
  onOpen,
  onSwap,
}: {
  lane: LaneId;
  velocity: number;
  accent: boolean;
  ghost: boolean;
  open: boolean;
  partnerLabel: string | null;
  onVelocity: (velocity: number, coalesce: boolean) => void;
  onAccent: (on: boolean) => void;
  onGhost: (on: boolean) => void;
  onOpen: (on: boolean) => void;
  onSwap: () => void;
}) {
  const drag = useRef(false);
  return (
    <div className="note-tools" aria-label="Nota selecionada">
      <strong>{editorLane(lane).label}</strong>
      <label>
        Velocidade
        <input
          type="range"
          min={1}
          max={127}
          value={velocity}
          aria-label="Velocidade"
          onPointerDown={() => {
            drag.current = false;
          }}
          onChange={(event) => {
            onVelocity(Number(event.target.value), drag.current);
            drag.current = true;
          }}
          onPointerUp={() => {
            drag.current = false;
          }}
        />
        <span className="val">{velocity}</span>
      </label>
      <label className="check">
        <input type="checkbox" checked={accent} onChange={(event) => onAccent(event.target.checked)} /> Acento
      </label>
      <label className="check">
        <input type="checkbox" checked={ghost} onChange={(event) => onGhost(event.target.checked)} /> Fantasma
      </label>
      {lane === "hihat" && (
        <label className="check">
          <input type="checkbox" checked={open} onChange={(event) => onOpen(event.target.checked)} /> Chimbal aberto
        </label>
      )}
      {partnerLabel && (
        <button type="button" className="btn tiny" onClick={onSwap}>
          Trocar para {partnerLabel}
        </button>
      )}
    </div>
  );
}
