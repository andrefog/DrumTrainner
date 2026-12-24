import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

const DRAG_THRESHOLD_PX = 6;

export type HorizontalBoardController = {
  containerRef: React.RefObject<HTMLDivElement | null>;
  isDragging: boolean;
  /** True right after a drag gesture so node click handlers can ignore accidental clicks. */
  wasDragged: () => boolean;
  scrollToX: (x: number, behavior?: ScrollBehavior) => void;
  scrollBy: (deltaX: number) => void;
  pointerHandlers: {
    onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => void;
    onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => void;
    onPointerUp: () => void;
    onPointerCancel: () => void;
    onPointerLeave: () => void;
  };
};

/**
 * Shared horizontal board interaction for both Kids and Adult roadmaps:
 * - Translates vertical mouse wheel into horizontal scrolling
 * - Drag-to-pan without firing accidental clicks on lesson nodes
 * - Auto-centers the active lesson on mount / when returning to the trail tab
 */
export function useHorizontalBoard(options: {
  enabled: boolean;
  initialFocusX: number | null;
  viewportAnchorRatio?: number;
}): HorizontalBoardController {
  const { enabled, initialFocusX, viewportAnchorRatio = 0.36 } = options;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const panningRef = useRef(false);
  const movedRef = useRef(false);
  const startXRef = useRef(0);
  const startScrollRef = useRef(0);
  const resetTimerRef = useRef<number | null>(null);
  const didAutoFocusRef = useRef(false);
  const [isDragging, setIsDragging] = useState(false);

  const scrollToX = useCallback(
    (x: number, behavior: ScrollBehavior = "smooth") => {
      const el = containerRef.current;
      if (!el) return;
      const target = Math.max(0, x - el.clientWidth * viewportAnchorRatio);
      el.scrollTo({ left: target, behavior });
    },
    [viewportAnchorRatio],
  );

  const scrollBy = useCallback((deltaX: number) => {
    containerRef.current?.scrollBy({ left: deltaX, behavior: "smooth" });
  }, []);

  // Vertical wheel -> horizontal board scroll
  useEffect(() => {
    const el = containerRef.current;
    if (!el || !enabled) return;
    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
        event.preventDefault();
        el.scrollLeft += event.deltaY * 1.15;
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [enabled]);

  // Auto-scroll to the active lesson when the board becomes visible
  useEffect(() => {
    if (!enabled) {
      didAutoFocusRef.current = false;
      return;
    }
    if (didAutoFocusRef.current || initialFocusX == null) return;
    didAutoFocusRef.current = true;
    const frame = window.requestAnimationFrame(() => {
      scrollToX(initialFocusX, "auto");
    });
    return () => window.cancelAnimationFrame(frame);
  }, [enabled, initialFocusX, scrollToX]);

  useEffect(
    () => () => {
      if (resetTimerRef.current !== null) window.clearTimeout(resetTimerRef.current);
    },
    [],
  );

  const finishPan = useCallback(() => {
    if (!panningRef.current) return;
    panningRef.current = false;
    setIsDragging(false);
    if (resetTimerRef.current !== null) window.clearTimeout(resetTimerRef.current);
    resetTimerRef.current = window.setTimeout(() => {
      movedRef.current = false;
      resetTimerRef.current = null;
    }, 30);
  }, []);

  const onPointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const el = containerRef.current;
    if (!el) return;
    panningRef.current = true;
    movedRef.current = false;
    startXRef.current = event.clientX;
    startScrollRef.current = el.scrollLeft;
    setIsDragging(true);
  }, []);

  const onPointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (!panningRef.current) return;
    const el = containerRef.current;
    if (!el) return;
    const dx = event.clientX - startXRef.current;
    if (Math.abs(dx) > DRAG_THRESHOLD_PX) movedRef.current = true;
    el.scrollLeft = startScrollRef.current - dx;
  }, []);

  const wasDragged = useCallback(() => movedRef.current, []);

  return {
    containerRef,
    isDragging,
    wasDragged,
    scrollToX,
    scrollBy,
    pointerHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: finishPan,
      onPointerCancel: finishPan,
      onPointerLeave: finishPan,
    },
  };
}
