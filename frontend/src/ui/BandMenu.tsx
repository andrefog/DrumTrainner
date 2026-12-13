import { useEffect, useRef } from "react";
import type { BandId, MixRoute } from "../audio/mixRouting";

export function BandMenu({
  label,
  choices,
  route,
  open,
  disabled,
  onToggleOpen,
  onClose,
  onCheck,
}: {
  label: string;
  choices: { id: BandId; label: string }[];
  route: MixRoute;
  open: boolean;
  disabled: boolean;
  onToggleOpen: () => void;
  onClose: () => void;
  onCheck: (id: BandId, on: boolean) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (!ref.current?.contains(event.target as Node)) onClose();
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  return (
    <div className="band-menu" ref={ref}>
      <button type="button" className="btn tiny" disabled={disabled} aria-expanded={open} onClick={onToggleOpen}>
        {label}
      </button>
      {open && !disabled && (
        <div className="band-pop" role="group" aria-label="Faixas da banda">
          {choices.map((choice) => (
            <label key={choice.id}>
              <input
                type="checkbox"
                checked={route.band[choice.id]}
                onChange={(event) => onCheck(choice.id, event.target.checked)}
              />{" "}
              {choice.label}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
