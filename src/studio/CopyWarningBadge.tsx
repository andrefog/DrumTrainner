import { useEffect, useId, useRef, useState } from "react";
import { WarningIcon } from "../ui/toolIcons";
import {
  COPY_WARNING_HOVER_DELAY_MS,
  COPY_WARNING_TOUCH_DURATION_MS,
  createCopyWarningController,
  type CopyWarningController,
  type CopyWarningState,
} from "./copyWarningController";

type BalloonPlacement = {
  left: number;
  top: number;
  arrowLeft: number;
  maxWidth: number;
};

type Props = {
  message: string;
  hoverDelayMs?: number;
  touchDurationMs?: number;
  /** Used in static rendering tests to assert balloon markup directly. */
  defaultOpen?: boolean;
};

const BALLOON_GAP_PX = 10;
const VIEWPORT_MARGIN_PX = 12;
const BALLOON_MAX_WIDTH_PX = 340;

function computePlacement(anchor: HTMLElement): BalloonPlacement {
  const rect = anchor.getBoundingClientRect();
  const viewportWidth = typeof window !== "undefined" ? window.innerWidth : 1024;
  const maxWidth = Math.min(BALLOON_MAX_WIDTH_PX, Math.max(200, viewportWidth - VIEWPORT_MARGIN_PX * 2));
  const anchorCenter = rect.left + rect.width / 2;
  const rawLeft = anchorCenter - maxWidth / 2;
  const left = Math.max(
    VIEWPORT_MARGIN_PX,
    Math.min(viewportWidth - VIEWPORT_MARGIN_PX - maxWidth, rawLeft),
  );
  const arrowLeft = Math.max(16, Math.min(maxWidth - 16, anchorCenter - left));
  return {
    left,
    top: rect.bottom + BALLOON_GAP_PX,
    arrowLeft,
    maxWidth,
  };
}

export function CopyWarningBadge({
  message,
  hoverDelayMs = COPY_WARNING_HOVER_DELAY_MS,
  touchDurationMs = COPY_WARNING_TOUCH_DURATION_MS,
  defaultOpen = false,
}: Props) {
  const tooltipId = useId();
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const controllerRef = useRef<CopyWarningController | null>(null);
  const lastPointerTypeRef = useRef<string | null>(null);
  const [state, setState] = useState<CopyWarningState>({
    open: defaultOpen,
    trigger: defaultOpen ? "tap" : null,
  });
  const [placement, setPlacement] = useState<BalloonPlacement | null>(null);

  useEffect(() => {
    const controller = createCopyWarningController(
      (next) => setState(next),
      { hoverDelayMs, touchDurationMs },
    );
    controllerRef.current = controller;
    return () => {
      controller.dispose();
      controllerRef.current = null;
    };
  }, [hoverDelayMs, touchDurationMs]);

  useEffect(() => {
    if (!state.open) return;
    const syncPlacement = () => {
      if (buttonRef.current) setPlacement(computePlacement(buttonRef.current));
    };
    syncPlacement();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") controllerRef.current?.onEscape();
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && wrapRef.current?.contains(target)) return;
      controllerRef.current?.onOutsidePress();
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("resize", syncPlacement);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("resize", syncPlacement);
    };
  }, [state.open]);

  return (
    <div className="studio-copy-warning-wrap" ref={wrapRef}>
      <button
        ref={buttonRef}
        type="button"
        className={`studio-btn studio-icon-btn studio-copy-warning-btn${state.open ? " is-open" : ""}`}
        aria-label="Aviso: editando como cópia"
        aria-expanded={state.open}
        aria-describedby={state.open ? tooltipId : undefined}
        onPointerDown={(event) => {
          lastPointerTypeRef.current = event.pointerType;
        }}
        onPointerEnter={(event) => {
          controllerRef.current?.onPointerEnter(event.pointerType);
        }}
        onPointerLeave={(event) => {
          controllerRef.current?.onPointerLeave(event.pointerType);
        }}
        onClick={() => {
          controllerRef.current?.onTap();
          lastPointerTypeRef.current = null;
        }}
        onFocus={(event) => {
          const pointer = lastPointerTypeRef.current;
          const isKeyboard =
            pointer == null ||
            (typeof event.currentTarget.matches === "function" && event.currentTarget.matches(":focus-visible"));
          if (isKeyboard && pointer !== "touch") {
            controllerRef.current?.onKeyboardFocus();
          }
        }}
        onBlur={() => {
          lastPointerTypeRef.current = null;
          controllerRef.current?.onBlur();
        }}
      >
        <WarningIcon />
      </button>
      {state.open ? (
        <div
          id={tooltipId}
          role="tooltip"
          className="studio-copy-warning-balloon"
          style={
            placement
              ? {
                  position: "fixed",
                  left: `${placement.left}px`,
                  top: `${placement.top}px`,
                  width: `${placement.maxWidth}px`,
                  ["--balloon-arrow-left" as string]: `${placement.arrowLeft}px`,
                }
              : undefined
          }
        >
          {message}
        </div>
      ) : null}
    </div>
  );
}
