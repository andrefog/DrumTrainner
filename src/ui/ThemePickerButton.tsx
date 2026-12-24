import { useCallback, useEffect, useReducer, useRef } from "react";
import { getAllThemes, getThemeById, type ThemeDefinition, type ThemeId } from "../theme/themes";
import { useTheme } from "../theme/useTheme";
import {
  INITIAL_THEME_PICKER_STATE,
  reduceThemePickerState,
} from "./themePickerState";
import "./profilePickers.css";

export type ThemePickerPreviewScope = "root" | "local";

export type ThemePickerViewProps = {
  value: ThemeId;
  open: boolean;
  previewId: ThemeId | null;
  themes: readonly ThemeDefinition[];
  placement?: "down" | "up";
  align?: "left" | "right";
  fullWidth?: boolean;
  ariaLabel?: string;
  onToggle: () => void;
  onPreview: (id: ThemeId | null) => void;
  onSelect: (id: ThemeId) => void;
};

/**
 * Stateless presentation view for `ThemePickerButton` (cleanly testable in SSR & unit tests).
 * Closed state displays a single touch-friendly button (>= 44px) with swatches + active theme name + chevron.
 * Open state displays a dynamic popover listing every registered theme from `getAllThemes()`.
 */
export function ThemePickerView({
  value,
  open,
  previewId,
  themes,
  placement = "down",
  align = "left",
  fullWidth = false,
  ariaLabel = "Tema visual",
  onToggle,
  onPreview,
  onSelect,
}: ThemePickerViewProps) {
  const activeTheme = getThemeById(previewId ?? value);

  return (
    <div
      className={`dt-theme-picker${open ? " is-open" : ""}${fullWidth ? " is-full" : ""}`}
      data-component="theme-picker"
      data-open={open ? "1" : "0"}
    >
      <button
        type="button"
        className="dt-theme-trigger"
        data-testid="theme-picker-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${ariaLabel}: ${activeTheme.label}`}
        onClick={onToggle}
      >
        <span className="dt-theme-trigger-left">
          <span className="dt-theme-swatches" aria-hidden="true">
            {activeTheme.previewSwatches.map((color, idx) => (
              <span key={idx} className="dt-theme-dot" style={{ background: color }} />
            ))}
          </span>
          <span className="dt-theme-trigger-label">{activeTheme.label}</span>
        </span>
        <ChevronDownIcon rotated={open} />
      </button>

      {open ? (
        <div
          className={`dt-theme-popover is-place-${placement} is-align-${align}`}
          role="listbox"
          aria-label={ariaLabel}
          data-testid="theme-picker-popover"
          onMouseLeave={() => onPreview(null)}
        >
          {themes.map((opt) => {
            const selected = opt.id === value;
            const previewing = opt.id === previewId;
            return (
              <button
                key={opt.id}
                type="button"
                role="option"
                aria-selected={selected}
                data-testid={`theme-option-${opt.id}`}
                data-theme-option={opt.id}
                className={`dt-theme-option${selected ? " is-selected" : ""}${previewing ? " is-previewing" : ""}`}
                onMouseEnter={() => onPreview(opt.id)}
                onFocus={() => onPreview(opt.id)}
                onClick={() => onSelect(opt.id)}
              >
                <span className="dt-theme-swatches" aria-hidden="true">
                  {opt.previewSwatches.map((color, idx) => (
                    <span key={idx} className="dt-theme-dot" style={{ background: color }} />
                  ))}
                </span>
                <span className="dt-theme-option-copy">
                  <strong>{opt.label}</strong>
                  <small>{opt.shortHint}</small>
                </span>
                <span className="dt-theme-check" aria-hidden="true">
                  {selected ? "✓" : ""}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Compact Theme Picker (Button + Popover) with live visual preview on hover/focus:
 * - `previewScope="root"` (default for in-app Settings & Adult Menu): previews live on `ThemeProvider` / `:root`.
 * - `previewScope="local"` (Start Screen Create/Edit Profile modal): notifies `onPreviewChange` so only
 *   the modal & its mini-preview reflect the hovered theme while keeping the Start Screen dark backdrop intact.
 * - Reverts cleanly on mouse leave, click outside, Escape, or unmount.
 */
export function ThemePickerButton({
  value,
  onChange,
  previewScope = "root",
  onPreviewChange,
  placement = "down",
  align = "left",
  fullWidth = false,
  ariaLabel = "Tema visual",
}: {
  value: ThemeId;
  onChange: (next: ThemeId) => void;
  previewScope?: ThemePickerPreviewScope;
  onPreviewChange?: (previewId: ThemeId | null) => void;
  placement?: "down" | "up";
  align?: "left" | "right";
  fullWidth?: boolean;
  ariaLabel?: string;
}) {
  const [state, dispatch] = useReducer(reduceThemePickerState, INITIAL_THEME_PICKER_STATE);
  const { setPreviewTheme } = useTheme();
  const rootRef = useRef<HTMLDivElement>(null);
  const onPreviewRef = useRef(onPreviewChange);
  const setRootPreviewRef = useRef(setPreviewTheme);
  const scopeRef = useRef(previewScope);

  useEffect(() => {
    onPreviewRef.current = onPreviewChange;
    setRootPreviewRef.current = setPreviewTheme;
    scopeRef.current = previewScope;
  }, [onPreviewChange, setPreviewTheme, previewScope]);

  const emitPreview = useCallback((id: ThemeId | null) => {
    if (scopeRef.current === "root") {
      setRootPreviewRef.current(id);
    }
    onPreviewRef.current?.(id);
  }, []);

  const handleToggle = useCallback(() => {
    if (state.open) {
      emitPreview(null);
    }
    dispatch({ type: "toggle" });
  }, [emitPreview, state.open]);

  const handleClose = useCallback(() => {
    emitPreview(null);
    dispatch({ type: "close" });
  }, [emitPreview]);

  const handlePreview = useCallback(
    (id: ThemeId | null) => {
      dispatch({ type: "preview", id });
      emitPreview(id);
    },
    [emitPreview],
  );

  const handleSelect = useCallback(
    (id: ThemeId) => {
      emitPreview(null);
      dispatch({ type: "select" });
      onChange(id);
    },
    [emitPreview, onChange],
  );

  // Cleanly revert any active preview if the component unmounts while hovering
  useEffect(() => {
    return () => {
      emitPreview(null);
    };
  }, [emitPreview]);

  // Close & revert on click outside or Escape key
  useEffect(() => {
    if (!state.open) return;

    const onPointerDown = (event: PointerEvent) => {
      const container = rootRef.current;
      if (!container) return;
      if (event.target instanceof Node && !container.contains(event.target)) {
        handleClose();
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        handleClose();
      }
    };

    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [handleClose, state.open]);

  const themes = getAllThemes();

  return (
    <div ref={rootRef} className={`dt-theme-picker-host${fullWidth ? " is-full" : ""}`}>
      <ThemePickerView
        value={value}
        open={state.open}
        previewId={state.previewId}
        themes={themes}
        placement={placement}
        align={align}
        fullWidth={fullWidth}
        ariaLabel={ariaLabel}
        onToggle={handleToggle}
        onPreview={handlePreview}
        onSelect={handleSelect}
      />
    </div>
  );
}

function ChevronDownIcon({ rotated }: { rotated: boolean }) {
  return (
    <svg
      className={`dt-theme-chevron${rotated ? " is-open" : ""}`}
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}
