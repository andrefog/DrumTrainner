import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import "./offsetMsControl.css";

const DEFAULT_STEPS = [-100, -10, 10, 100] as const;
const LONG_PRESS_DELAY_MS = 400;
const LONG_PRESS_INTERVAL_MS = 90;

export function clampOffsetMs(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min <= 0 && max >= 0 ? 0 : min;
  return Math.round(Math.min(max, Math.max(min, value)));
}

export function sanitizeOffsetDraft(raw: string, allowNegative: boolean): string {
  const trimmed = raw.replace(/\s+/g, "");
  if (!trimmed) return "";
  let sign = "";
  let rest = trimmed;
  if (trimmed[0] === "-") {
    if (allowNegative) sign = "-";
    rest = trimmed.slice(1);
  } else if (trimmed[0] === "+") {
    sign = "+";
    rest = trimmed.slice(1);
  }
  const digits = rest.replace(/[^0-9]/g, "");
  return `${sign}${digits}`;
}

export function parseOffsetDraft(raw: string, allowNegative: boolean): number | null {
  const clean = raw.trim();
  if (!clean || clean === "-" || clean === "+") return null;
  if (!allowNegative && clean.startsWith("-")) return null;
  if (!/^[+-]?\d+$/.test(clean)) return null;
  const parsed = Number.parseInt(clean, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

export function toggleDraftSign(
  draft: string,
  currentValue: number,
  min: number,
  max: number,
): { draft: string; commit: number | null } {
  const trimmed = draft.trim();
  if (trimmed === "") return { draft: "-", commit: null };
  if (trimmed === "-") return { draft: "", commit: null };
  if (trimmed === "+") return { draft: "-", commit: null };
  const parsed = parseOffsetDraft(trimmed, true);
  const base = parsed ?? currentValue;
  if (base === 0) return { draft: "-", commit: null };
  const flipped = clampOffsetMs(-base, min, max);
  return { draft: String(flipped), commit: flipped };
}

export function formatRangeHint(min: number, max: number): string {
  const fmt = (n: number) => (n > 0 ? `+${n}` : `${n}`);
  return `${fmt(min)} a ${fmt(max)} ms`;
}

export type OffsetMsControlProps = {
  label: string;
  ariaLabel?: string;
  value: number;
  min: number;
  max: number;
  /** Target value for the compact reset button (defaults to 0). */
  resetValue?: number;
  /** Compact text on the reset button (defaults to "Zerar" when resetValue === 0). */
  resetLabel?: string;
  /** Step buttons rendered in a touch-friendly 48x48 row (default [-100, -10, 10, 100]). */
  steps?: readonly number[];
  /** Optional button/element placed on the top right (e.g. "Testar" or "Calibrar"). */
  headerAction?: ReactNode;
  onChange: (nextMs: number) => void;
};

/**
 * Tablet-first Text-Field Stepper for millisecond offsets & output latency.
 * Intentionally omits `<input type="range">` so touch scrolling never drags values accidentally.
 */
export function OffsetMsControl({
  label,
  ariaLabel,
  value,
  min,
  max,
  resetValue = 0,
  resetLabel,
  steps = DEFAULT_STEPS,
  headerAction,
  onChange,
}: OffsetMsControlProps) {
  const allowNegative = min < 0;
  const safeValue = clampOffsetMs(value, min, max);
  const safeReset = clampOffsetMs(resetValue, min, max);
  const resolvedResetLabel = resetLabel ?? (safeReset === 0 ? "Zerar" : `${safeReset} ms`);

  const [draft, setDraft] = useState<string>(() => String(safeValue));
  const [focused, setFocused] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const valueRef = useRef(safeValue);
  valueRef.current = safeValue;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const holdTimeoutRef = useRef<number | null>(null);
  const holdIntervalRef = useRef<number | null>(null);

  // Sync draft when external value updates (profile switch, calibration, steppers) while not typing
  useEffect(() => {
    if (!focused) {
      setDraft(String(safeValue));
    }
  }, [focused, safeValue]);

  const stopHold = useCallback(() => {
    if (holdTimeoutRef.current !== null) {
      window.clearTimeout(holdTimeoutRef.current);
      holdTimeoutRef.current = null;
    }
    if (holdIntervalRef.current !== null) {
      window.clearInterval(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
  }, []);

  useEffect(() => () => stopHold(), [stopHold]);

  const applyDelta = useCallback(
    (delta: number) => {
      const next = clampOffsetMs(valueRef.current + delta, min, max);
      valueRef.current = next;
      setDraft(String(next));
      onChangeRef.current(next);
    },
    [max, min],
  );

  const startHold = useCallback(
    (delta: number) => {
      stopHold();
      applyDelta(delta);
      holdTimeoutRef.current = window.setTimeout(() => {
        holdTimeoutRef.current = null;
        holdIntervalRef.current = window.setInterval(() => {
          applyDelta(delta);
        }, LONG_PRESS_INTERVAL_MS);
      }, LONG_PRESS_DELAY_MS);
    },
    [applyDelta, stopHold],
  );

  const commitDraft = useCallback(() => {
    const parsed = parseOffsetDraft(draft, allowNegative);
    if (parsed === null) {
      setDraft(String(valueRef.current));
      return;
    }
    const clamped = clampOffsetMs(parsed, min, max);
    valueRef.current = clamped;
    setDraft(String(clamped));
    if (clamped !== value) {
      onChangeRef.current(clamped);
    }
  }, [allowNegative, draft, max, min, value]);

  const handleInputChange = (raw: string) => {
    const cleaned = sanitizeOffsetDraft(raw, allowNegative);
    setDraft(cleaned);
    const parsed = parseOffsetDraft(cleaned, allowNegative);
    if (parsed !== null && parsed >= min && parsed <= max) {
      valueRef.current = parsed;
      onChangeRef.current(parsed);
    }
  };

  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      commitDraft();
      event.currentTarget.blur();
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      setDraft(String(valueRef.current));
      event.currentTarget.blur();
      return;
    }
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      const mag = event.shiftKey ? 100 : 10;
      applyDelta(event.key === "ArrowUp" ? mag : -mag);
    }
  };

  const handleToggleSign = () => {
    const res = toggleDraftSign(draft, valueRef.current, min, max);
    setDraft(res.draft);
    if (res.commit !== null) {
      valueRef.current = res.commit;
      onChangeRef.current(res.commit);
    } else {
      inputRef.current?.focus();
    }
  };

  const handleReset = () => {
    valueRef.current = safeReset;
    setDraft(String(safeReset));
    onChangeRef.current(safeReset);
  };

  return (
    <div className="offset-ms-control" data-component="offset-ms-control">
      <div className="offset-ms-head">
        <div className="offset-ms-label-group">
          <span className="offset-ms-label">{label}</span>
          <span className="offset-ms-range-hint">{formatRangeHint(min, max)}</span>
        </div>
        {headerAction ? <div className="offset-ms-header-action">{headerAction}</div> : null}
      </div>

      <div className="offset-ms-input-row">
        <div className={`offset-ms-field${focused ? " is-focused" : ""}`}>
          <input
            ref={inputRef}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            spellCheck={false}
            className="offset-ms-input"
            aria-label={ariaLabel ?? `${label} em milissegundos`}
            value={draft}
            onFocus={(event) => {
              setFocused(true);
              event.currentTarget.select();
            }}
            onBlur={() => {
              setFocused(false);
              commitDraft();
            }}
            onChange={(event) => handleInputChange(event.target.value)}
            onKeyDown={handleInputKeyDown}
          />
          <span className="offset-ms-suffix" aria-hidden="true">
            ms
          </span>
        </div>

        {allowNegative ? (
          <button
            type="button"
            className="offset-ms-util-btn"
            aria-label="Alternar sinal positivo ou negativo"
            title="Alternar sinal (+/-)"
            onClick={handleToggleSign}
          >
            +/−
          </button>
        ) : null}

        <button
          type="button"
          className="offset-ms-util-btn is-reset"
          aria-label={`Voltar ${label} para ${safeReset} ms`}
          title={`Voltar para ${safeReset} ms`}
          onClick={handleReset}
        >
          {resolvedResetLabel}
        </button>
      </div>

      <div className="offset-ms-steppers" role="group" aria-label={`Ajuste rápido de ${label}`}>
        {steps.map((delta) => {
          const text = delta > 0 ? `+${delta}` : `−${Math.abs(delta)}`;
          return (
            <button
              key={delta}
              type="button"
              className="offset-ms-step-btn"
              aria-label={`${delta > 0 ? "Aumentar" : "Diminuir"} ${Math.abs(delta)} ms`}
              title={`Segure para repetir (${delta > 0 ? `+${delta}` : delta} ms)`}
              onPointerDown={(event) => {
                if (event.button !== 0 && event.pointerType === "mouse") return;
                event.preventDefault();
                startHold(delta);
              }}
              onPointerUp={stopHold}
              onPointerLeave={stopHold}
              onPointerCancel={stopHold}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  applyDelta(delta);
                }
              }}
            >
              {text}
            </button>
          );
        })}
      </div>
    </div>
  );
}
