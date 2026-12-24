/**
 * Pure geometry and playhead-projection helpers for the bottom-docked single-line
 * horizontal sheet strip (Rolling continuous mode vs. Fixed paged-line mode).
 * Zero DOM reads — safe inside 60fps requestAnimationFrame loops and Vitest.
 */

import type { BottomSheetFlow } from "../prefs/uiPrefs";

export const BOTTOM_ROLLING_ANCHOR_RATIO = 0.22;
export const BOTTOM_ROLLING_ANCHOR_MIN_PX = 64;
export const BOTTOM_ROLLING_ANCHOR_MAX_PX = 220;
export const BOTTOM_MIN_MEASURE_W = 148;

export type BottomStripGeometry = {
  /** Number of full measures visible side-by-side per page in `paged` mode. */
  readonly measuresPerPage: number;
  /** Rendered pixel width of each measure in the horizontal strip. */
  readonly measureW: number;
  /** Rendered pixel height of each measure SVG (fits container cleanly with zero vertical scroll). */
  readonly systemH: number;
  /** Scale factor applied relative to `baseMeasureW`. */
  readonly scale: number;
  /** Total horizontal track width for all measures. */
  readonly trackWidth: number;
};

export function computeBottomStripGeometry(input: {
  viewportW: number;
  viewportH: number;
  baseMeasureW: number;
  baseSystemH: number;
  totalMeasures: number;
  mode: BottomSheetFlow;
}): BottomStripGeometry {
  const safeW = Math.max(200, input.viewportW);
  const safeH = Math.max(96, input.viewportH);
  const baseW = Math.max(120, input.baseMeasureW);
  const baseH = Math.max(80, input.baseSystemH);
  const count = Math.max(1, input.totalMeasures);

  const verticalScale = Math.max(0.58, Math.min(1.18, (safeH - 6) / baseH));
  const scaledNaturalW = Math.max(BOTTOM_MIN_MEASURE_W, Math.round(baseW * verticalScale));
  const measuresPerPage = Math.max(1, Math.floor(safeW / scaledNaturalW));

  const measureW =
    input.mode === "paged"
      ? safeW / measuresPerPage
      : scaledNaturalW;
  const scale = measureW / baseW;
  const systemH = Math.max(86, Math.min(safeH - 4, Math.round(baseH * verticalScale)));

  return {
    measuresPerPage,
    measureW,
    systemH,
    scale,
    trackWidth: count * measureW,
  };
}

export type BottomStripPlayheadTransform = {
  /** Horizontal CSS translateX (px) applied to the horizontal measure strip. */
  readonly trackTranslateX: number;
  /** Horizontal CSS X coordinate (px) of the visible playhead line inside the strip viewport. */
  readonly playheadX: number;
  /** Active 0-based page index (used in `paged` mode). */
  readonly pageIndex: number;
};

export function computeBottomStripPlayhead(input: {
  mode: BottomSheetFlow;
  measureIndex: number;
  noteOffsetX: number;
  measureW: number;
  measuresPerPage: number;
  viewportW: number;
}): BottomStripPlayheadTransform {
  const safeW = Math.max(200, input.viewportW);
  const safeMeasureW = Math.max(1, input.measureW);
  const safeMeasure = Math.max(0, Math.floor(input.measureIndex));
  const perPage = Math.max(1, Math.floor(input.measuresPerPage));

  if (input.mode === "rolling") {
    const hitX = Math.max(
      BOTTOM_ROLLING_ANCHOR_MIN_PX,
      Math.min(BOTTOM_ROLLING_ANCHOR_MAX_PX, Math.round(safeW * BOTTOM_ROLLING_ANCHOR_RATIO)),
    );
    const contentPlayheadX = safeMeasure * safeMeasureW + input.noteOffsetX;
    return {
      trackTranslateX: hitX - contentPlayheadX,
      playheadX: hitX,
      pageIndex: Math.floor(safeMeasure / perPage),
    };
  }

  // Fixed paged-line mode: keep the current line of measures completely static while the needle
  // sweeps across it, then jump automatically to the next page when crossing the line boundary.
  const pageIndex = Math.floor(safeMeasure / perPage);
  const colInPage = safeMeasure - pageIndex * perPage;
  const trackTranslateX = -(pageIndex * perPage * safeMeasureW);
  const playheadX = colInPage * safeMeasureW + input.noteOffsetX;
  return {
    trackTranslateX,
    playheadX,
    pageIndex,
  };
}
