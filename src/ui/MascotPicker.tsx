import { MASCOT_CATALOG, RANDOM_MASCOT_ART } from "./mascot/art";
import type { MascotChoice } from "./mascot/mood";
import "./profilePickers.css";

type Props = {
  value: MascotChoice;
  onChange: (next: MascotChoice) => void;
  ariaLabel?: string;
  compact?: boolean;
};

/**
 * Purely visual mascot selector grid shared by Create Profile, Edit Profile, and Settings.
 * Renders only mascot illustrations (plus the "?" silhouette random option) with ZERO visible names,
 * comfortable touch targets (>= 48px), `--dt-*` selection highlight, and accessible `aria-label`s.
 */
export function MascotPicker({
  value,
  onChange,
  ariaLabel = "Escolher mascote",
  compact = false,
}: Props) {
  return (
    <div
      className={`dt-mascot-grid${compact ? " is-compact" : ""}`}
      role="group"
      aria-label={ariaLabel}
      data-component="mascot-picker"
    >
      {MASCOT_CATALOG.map((item) => {
        const selected = value === item.id;
        return (
          <button
            key={item.id}
            type="button"
            className={`dt-mascot-btn${selected ? " is-selected" : ""}`}
            aria-label={`Selecionar mascote ${item.name}`}
            aria-pressed={selected}
            data-mascot-option={item.id}
            onClick={() => onChange(item.id)}
          >
            <img src={item.previewArt} alt="" draggable={false} />
          </button>
        );
      })}
      <button
        type="button"
        className={`dt-mascot-btn is-random${value === "random" ? " is-selected" : ""}`}
        aria-label="Escolher mascote aleatório"
        title="Escolher mascote aleatório"
        aria-pressed={value === "random"}
        data-mascot-option="random"
        onClick={() => onChange("random")}
      >
        <img src={RANDOM_MASCOT_ART} alt="" draggable={false} />
      </button>
    </div>
  );
}
