import { describe, expect, it } from "vitest";
import {
  BOTTOM_ROLLING_ANCHOR_RATIO,
  computeBottomStripGeometry,
  computeBottomStripPlayhead,
} from "./bottomSheetLayout";

describe("bottomSheetLayout (horizontal strip Rolling vs. Paged)", () => {
  it("keeps the playhead anchored and translates the horizontal strip continuously in rolling mode", () => {
    const geom = computeBottomStripGeometry({
      viewportW: 1000,
      viewportH: 150,
      baseMeasureW: 240,
      baseSystemH: 120,
      totalMeasures: 16,
      mode: "rolling",
    });

    const atStart = computeBottomStripPlayhead({
      mode: "rolling",
      measureIndex: 0,
      noteOffsetX: 20,
      measureW: geom.measureW,
      measuresPerPage: geom.measuresPerPage,
      viewportW: 1000,
    });
    const later = computeBottomStripPlayhead({
      mode: "rolling",
      measureIndex: 3,
      noteOffsetX: 80,
      measureW: geom.measureW,
      measuresPerPage: geom.measuresPerPage,
      viewportW: 1000,
    });

    expect(atStart.playheadX).toBe(Math.round(1000 * BOTTOM_ROLLING_ANCHOR_RATIO));
    expect(later.playheadX).toBe(atStart.playheadX);
    expect(later.trackTranslateX).toBeLessThan(atStart.trackTranslateX);
  });

  it("fills width cleanly and flips pages only when crossing a line boundary in paged mode", () => {
    const geom = computeBottomStripGeometry({
      viewportW: 1000,
      viewportH: 150,
      baseMeasureW: 240,
      baseSystemH: 120,
      totalMeasures: 16,
      mode: "paged",
    });

    expect(geom.measuresPerPage).toBeGreaterThanOrEqual(2);
    expect(geom.measureW * geom.measuresPerPage).toBeCloseTo(1000, 3);
    expect(geom.systemH).toBeLessThanOrEqual(146);

    const bar0 = computeBottomStripPlayhead({
      mode: "paged",
      measureIndex: 0,
      noteOffsetX: 30,
      measureW: geom.measureW,
      measuresPerPage: geom.measuresPerPage,
      viewportW: 1000,
    });
    const bar1 = computeBottomStripPlayhead({
      mode: "paged",
      measureIndex: 1,
      noteOffsetX: 30,
      measureW: geom.measureW,
      measuresPerPage: geom.measuresPerPage,
      viewportW: 1000,
    });
    const nextPage = computeBottomStripPlayhead({
      mode: "paged",
      measureIndex: geom.measuresPerPage,
      noteOffsetX: 30,
      measureW: geom.measureW,
      measuresPerPage: geom.measuresPerPage,
      viewportW: 1000,
    });

    // Same line: strip stays fixed while needle advances horizontally
    expect(bar0.pageIndex).toBe(0);
    expect(bar1.pageIndex).toBe(0);
    expect(bar1.trackTranslateX).toBe(bar0.trackTranslateX);
    expect(bar1.playheadX).toBeGreaterThan(bar0.playheadX);

    // Crossing line boundary jumps cleanly to page 1 and resets needle to left of page
    expect(nextPage.pageIndex).toBe(1);
    expect(nextPage.trackTranslateX).toBeCloseTo(-1000, 3);
    expect(nextPage.playheadX).toBeCloseTo(bar0.playheadX, 3);
  });
});
