import { useEffect, useMemo, useState, type RefObject } from "react";
import type { SheetDockPosition } from "../prefs/uiPrefs";
import type { VisualMode } from "../types/score";
import { computeViewportLayoutBudget, type ViewportLayoutBudget } from "./viewportBudget";

function readFallbackSize(): { width: number; height: number } {
  if (typeof window === "undefined") return { width: 1280, height: 800 };
  return { width: window.innerWidth, height: window.innerHeight };
}

/**
 * Observes the real playable container dimensions via ResizeObserver (with window resize fallback)
 * and computes the live Display Priority Budget (P0 -> P3) for Gameplay.
 */
export function useViewportLayoutBudget(
  containerRef: RefObject<HTMLElement | null>,
  options: {
    mode: VisualMode;
    auxSheetWanted: boolean;
    sheetDock?: SheetDockPosition;
    mascotEnabled: boolean;
  },
): ViewportLayoutBudget {
  const [size, setSize] = useState(readFallbackSize);

  useEffect(() => {
    const el = containerRef.current;
    const measure = () => {
      const nextWidth = el && el.clientWidth > 0 ? el.clientWidth : window.innerWidth;
      const nextHeight = el && el.clientHeight > 0 ? el.clientHeight : window.innerHeight;
      setSize((prev) =>
        prev.width === nextWidth && prev.height === nextHeight
          ? prev
          : { width: nextWidth, height: nextHeight },
      );
    };

    measure();
    window.addEventListener("resize", measure);
    if (!el || typeof ResizeObserver === "undefined") {
      return () => window.removeEventListener("resize", measure);
    }

    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [containerRef]);

  return useMemo(
    () =>
      computeViewportLayoutBudget({
        width: size.width,
        height: size.height,
        mode: options.mode,
        auxSheetWanted: options.auxSheetWanted,
        sheetDock: options.sheetDock,
        mascotEnabled: options.mascotEnabled,
      }),
    [size.width, size.height, options.mode, options.auxSheetWanted, options.sheetDock, options.mascotEnabled],
  );
}
