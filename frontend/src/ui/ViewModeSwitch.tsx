import type { VisualMode } from "../types/score";

const VIEW_MODES: { id: VisualMode; label: string }[] = [
  { id: "rockband", label: "3D" },
  { id: "melodics", label: "2D" },
  { id: "staff", label: "Só partitura" },
];

export function ViewModeSwitch({ mode, onMode }: { mode: VisualMode; onMode: (mode: VisualMode) => void }) {
  return (
    <div className="view-switch" role="group" aria-label="Modo visual" data-screen="view-mode">
      {VIEW_MODES.map(({ id, label }) => (
        <button key={id} type="button" aria-pressed={mode === id} onClick={() => onMode(id)}>
          {label}
        </button>
      ))}
    </div>
  );
}
