import type { VisualMode } from "../types/score";
import { FiveLineStaffIcon, FlatHighwayIcon, PerspectiveHighwayIcon } from "./toolIcons";

const VIEW_MODES: {
  id: VisualMode;
  label: string;
  Icon: typeof PerspectiveHighwayIcon;
}[] = [
  { id: "rockband", label: "Vista 3D", Icon: PerspectiveHighwayIcon },
  { id: "melodics", label: "Vista 2D", Icon: FlatHighwayIcon },
  { id: "staff", label: "Só partitura", Icon: FiveLineStaffIcon },
];

export function ViewModeSwitch({ mode, onMode }: { mode: VisualMode; onMode: (mode: VisualMode) => void }) {
  return (
    <div className="view-switch" role="group" aria-label="Modo visual" data-screen="view-mode">
      {VIEW_MODES.map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          aria-pressed={mode === id}
          aria-label={label}
          title={label}
          onClick={() => onMode(id)}
        >
          <Icon />
        </button>
      ))}
    </div>
  );
}
