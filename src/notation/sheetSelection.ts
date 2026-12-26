/**
 * Pure helpers for touch-friendly sheet music range selection:
 * - Mouse vs. touch/pen pointer discrimination
 * - Long-press threshold constants
 * - 2-tap range marking ("Marcar trecho") state transitions
 * - Selection boundary handle resizing (start/end)
 * - Edge auto-scroll velocity calculation (vertical & horizontal)
 */

export const TOUCH_LONG_PRESS_MS = 350;
export const TOUCH_MOVE_CANCEL_PX = 9;
export const AUTO_SCROLL_EDGE_PX = 56;
export const AUTO_SCROLL_MAX_PX_PER_SEC = 460;

export type BarSelection = {
  start: number;
  end: number;
};

export type TwoTapMarkState =
  | { active: false; firstBar: null }
  | { active: true; firstBar: BarSelection | null };

export const IDLE_TWO_TAP_MARK: TwoTapMarkState = {
  active: false,
  firstBar: null,
};

export function isTouchLikePointer(pointerType: string | undefined | null): boolean {
  return pointerType === "touch" || pointerType === "pen";
}

export function exceededTouchMoveThreshold(
  startX: number,
  startY: number,
  currentX: number,
  currentY: number,
  thresholdPx = TOUCH_MOVE_CANCEL_PX,
): boolean {
  const dx = currentX - startX;
  const dy = currentY - startY;
  return dx * dx + dy * dy > thresholdPx * thresholdPx;
}

export function toggleTwoTapMark(state: TwoTapMarkState): TwoTapMarkState {
  return state.active ? IDLE_TWO_TAP_MARK : { active: true, firstBar: null };
}

export type TwoTapResult =
  | { handled: false; nextState: TwoTapMarkState }
  | {
      handled: true;
      completed: boolean;
      range: BarSelection;
      nextState: TwoTapMarkState;
    };

/**
 * Advance the 2-tap "Marcar trecho" workflow on a measure tap:
 * - 1st tap anchors the starting bar (while keeping 2-tap mode active so the user can scroll).
 * - 2nd tap computes ordered `[min, max]` range and exits 2-tap mode.
 */
export function applyTwoTapBar(
  state: TwoTapMarkState,
  clickedStartBar: number,
  clickedEndBar: number,
): TwoTapResult {
  if (!state.active) {
    return { handled: false, nextState: state };
  }
  const barStart = Math.min(clickedStartBar, clickedEndBar);
  const barEnd = Math.max(clickedStartBar, clickedEndBar);

  if (!state.firstBar) {
    const firstBar = { start: barStart, end: barEnd };
    return {
      handled: true,
      completed: false,
      range: firstBar,
      nextState: { active: true, firstBar },
    };
  }

  const from = Math.min(state.firstBar.start, barStart);
  const to = Math.max(state.firstBar.end, barEnd);
  return {
    handled: true,
    completed: true,
    range: { start: from, end: to },
    nextState: IDLE_TWO_TAP_MARK,
  };
}

export type SelectionHandleKind = "start" | "end";

/**
 * Compute updated `[start, end]` bar range while dragging either selection boundary handle.
 * Keeps the opposite endpoint anchored and gracefully flips if dragged past the anchor.
 */
export function computeSelectionHandleRange(
  handle: SelectionHandleKind,
  anchorSelection: BarSelection,
  targetStartBar: number,
  targetEndBar: number,
): BarSelection {
  const selStart = Math.min(anchorSelection.start, anchorSelection.end);
  const selEnd = Math.max(anchorSelection.start, anchorSelection.end);
  const tStart = Math.min(targetStartBar, targetEndBar);
  const tEnd = Math.max(targetStartBar, targetEndBar);

  if (handle === "start") {
    if (tStart <= selEnd) {
      return { start: tStart, end: selEnd };
    }
    return { start: selEnd, end: tEnd };
  }

  if (tEnd >= selStart) {
    return { start: selStart, end: tEnd };
  }
  return { start: tStart, end: selStart };
}

/**
 * Identify the first and last rendered visual measure indices overlapped by `selection`
 * so boundary resize handles attach accurately in both expanded and compact repeat layouts.
 */
export function findSelectionBoundaryCells(
  measures: readonly { start: number; end: number }[],
  selection: BarSelection | null,
): { startIndex: number; endIndex: number } | null {
  if (!selection || measures.length === 0) return null;
  const selStart = Math.min(selection.start, selection.end);
  const selEnd = Math.max(selection.start, selection.end);
  let startIndex = -1;
  let endIndex = -1;
  for (let i = 0; i < measures.length; i++) {
    const m = measures[i];
    if (m.end >= selStart && m.start <= selEnd) {
      if (startIndex === -1) startIndex = i;
      endIndex = i;
    }
  }
  if (startIndex === -1 || endIndex === -1) return null;
  return { startIndex, endIndex };
}

/**
 * Smooth edge auto-scroll velocity (px/sec) for both vertical (side sheet) and
 * horizontal (bottom strip) scroll containers during touch/mouse range dragging.
 */
export function computeEdgeAutoScrollVelocity(
  pointerCoord: number,
  viewportStart: number,
  viewportEnd: number,
  edgePx = AUTO_SCROLL_EDGE_PX,
  maxSpeedPxPerSec = AUTO_SCROLL_MAX_PX_PER_SEC,
): number {
  const span = viewportEnd - viewportStart;
  if (!(span > 0) || !(edgePx > 0) || !(maxSpeedPxPerSec > 0)) return 0;
  const effectiveEdge = Math.min(edgePx, span * 0.35);
  if (!(effectiveEdge > 0)) return 0;

  if (pointerCoord < viewportStart + effectiveEdge) {
    const ratio = Math.min(1, Math.max(0, (viewportStart + effectiveEdge - pointerCoord) / effectiveEdge));
    return -(ratio * ratio) * maxSpeedPxPerSec;
  }
  if (pointerCoord > viewportEnd - effectiveEdge) {
    const ratio = Math.min(1, Math.max(0, (pointerCoord - (viewportEnd - effectiveEdge)) / effectiveEdge));
    return ratio * ratio * maxSpeedPxPerSec;
  }
  return 0;
}

/** User-facing PT-BR helper copy when 2-tap marking mode is active. */
export function twoTapHintLabel(state: TwoTapMarkState): string | null {
  if (!state.active) return null;
  if (!state.firstBar) return "Toque no compasso inicial";
  const barNum = Math.min(state.firstBar.start, state.firstBar.end) + 1;
  return `Início: c. ${barNum} — toque no compasso final`;
}
