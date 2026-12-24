import { useEffect, useRef, useState } from "react";
import {
  JUDGE_DIFFICULTIES,
  JUDGE_DIFFICULTY_IDS,
  type JudgeDifficultyId,
} from "../judge/difficulty";

export function DifficultyPicker({
  value,
  onChange,
  variant = "topbar",
}: {
  value: JudgeDifficultyId;
  onChange: (next: JudgeDifficultyId) => void;
  variant?: "topbar" | "settings";
}) {
  const [open, setOpen] = useState(false);
  const hostRef = useRef<HTMLDivElement>(null);
  const current = JUDGE_DIFFICULTIES[value];

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!hostRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (variant === "settings") {
    return (
      <div className="diff-settings" role="radiogroup" aria-label="Dificuldade">
        <span className="diff-settings-title">Dificuldade</span>
        <div className="diff-settings-grid">
          {JUDGE_DIFFICULTY_IDS.map((id) => {
            const meta = JUDGE_DIFFICULTIES[id];
            const active = id === value;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={active}
                className={`diff-card${active ? " is-on" : ""}`}
                data-level={meta.level}
                onClick={() => onChange(id)}
              >
                <span className="diff-card-head">
                  <span className="diff-level-num">{meta.level}</span>
                  <span className="diff-card-emoji" aria-hidden="true">{meta.badge}</span>
                  <strong className="diff-card-name">{meta.name}</strong>
                </span>
                <span className="diff-card-desc">{meta.description}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div ref={hostRef} className={`diff-picker${open ? " is-open" : ""}`} data-screen="difficulty">
      <button
        type="button"
        className="diff-trigger"
        data-level={current.level}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Dificuldade: Nível ${current.level} — ${current.name}`}
        title={`Nível ${current.level}: ${current.name} — ${current.description}`}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="diff-trigger-badge" aria-hidden="true">{current.badge}</span>
        <span className="diff-trigger-lvl">Nv.{current.level}</span>
        <span className="diff-trigger-name">{current.shortName}</span>
        <span className="diff-trigger-caret" aria-hidden="true">▾</span>
      </button>
      {open ? (
        <div className="diff-popover" role="listbox" aria-label="Escolher dificuldade">
          {JUDGE_DIFFICULTY_IDS.map((id) => {
            const meta = JUDGE_DIFFICULTIES[id];
            const active = id === value;
            return (
              <button
                key={id}
                type="button"
                role="option"
                aria-selected={active}
                className={`diff-option${active ? " is-on" : ""}`}
                data-level={meta.level}
                onClick={() => {
                  onChange(id);
                  setOpen(false);
                }}
              >
                <span className="diff-option-head">
                  <span className="diff-level-num">{meta.level}</span>
                  <span aria-hidden="true">{meta.badge}</span>
                  <strong>{meta.name}</strong>
                </span>
                <span className="diff-option-desc">{meta.description}</span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
