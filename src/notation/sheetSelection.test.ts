import { describe, expect, it } from "vitest";
import {
  IDLE_TWO_TAP_MARK,
  applyTwoTapBar,
  computeEdgeAutoScrollVelocity,
  computeSelectionHandleRange,
  exceededTouchMoveThreshold,
  findSelectionBoundaryCells,
  isTouchLikePointer,
  toggleTwoTapMark,
  twoTapHintLabel,
} from "./sheetSelection";

describe("sheetSelection (touch-friendly range selection helpers)", () => {
  it("distinguishes touch/pen pointers from mouse pointers and checks long-press move drift", () => {
    expect(isTouchLikePointer("touch")).toBe(true);
    expect(isTouchLikePointer("pen")).toBe(true);
    expect(isTouchLikePointer("mouse")).toBe(false);
    expect(isTouchLikePointer(undefined)).toBe(false);

    expect(exceededTouchMoveThreshold(100, 100, 105, 104, 9)).toBe(false);
    expect(exceededTouchMoveThreshold(100, 100, 110, 100, 9)).toBe(true);
  });

  it("supports 2-tap 'Marcar trecho' forward and backward while keeping scroll free between taps", () => {
    const armed = toggleTwoTapMark(IDLE_TWO_TAP_MARK);
    expect(armed.active).toBe(true);
    expect(twoTapHintLabel(armed)).toBe("Toque no compasso inicial");

    // 1st tap on bar 10
    const step1 = applyTwoTapBar(armed, 10, 10);
    expect(step1.handled).toBe(true);
    if (!step1.handled) return;
    expect(step1.completed).toBe(false);
    expect(step1.range).toEqual({ start: 10, end: 10 });
    expect(step1.nextState.active).toBe(true);
    expect(twoTapHintLabel(step1.nextState)).toBe("Início: c. 11 — toque no compasso final");

    // 2nd tap backwards on bar 4 -> auto-orders min..max and exits 2-tap mode
    const step2 = applyTwoTapBar(step1.nextState, 4, 4);
    expect(step2.handled).toBe(true);
    if (!step2.handled) return;
    expect(step2.completed).toBe(true);
    expect(step2.range).toEqual({ start: 4, end: 10 });
    expect(step2.nextState.active).toBe(false);
  });

  it("computes boundary handle resize ranges smoothly including cross-over inversion", () => {
    const base = { start: 4, end: 8 };
    expect(computeSelectionHandleRange("start", base, 2, 2)).toEqual({ start: 2, end: 8 });
    expect(computeSelectionHandleRange("start", base, 6, 6)).toEqual({ start: 6, end: 8 });
    expect(computeSelectionHandleRange("start", base, 11, 11)).toEqual({ start: 8, end: 11 });

    expect(computeSelectionHandleRange("end", base, 12, 12)).toEqual({ start: 4, end: 12 });
    expect(computeSelectionHandleRange("end", base, 5, 5)).toEqual({ start: 4, end: 5 });
    expect(computeSelectionHandleRange("end", base, 1, 1)).toEqual({ start: 1, end: 4 });
  });

  it("locates visual boundary measure cells across compact repeat blocks", () => {
    const cells = [
      { start: 0, end: 3 }, // 4x repeat block
      { start: 4, end: 4 },
      { start: 5, end: 8 }, // 4x repeat block
      { start: 9, end: 9 },
    ];
    expect(findSelectionBoundaryCells(cells, { start: 4, end: 8 })).toEqual({
      startIndex: 1,
      endIndex: 2,
    });
    expect(findSelectionBoundaryCells(cells, null)).toBeNull();
  });

  it("computes signed edge auto-scroll velocity only near container edges", () => {
    // Interior: zero
    expect(computeEdgeAutoScrollVelocity(200, 0, 400, 56, 400)).toBe(0);
    // Near top/left edge: negative velocity
    const nearStart = computeEdgeAutoScrollVelocity(10, 0, 400, 56, 400);
    expect(nearStart).toBeLessThan(0);
    // Past top/left edge: clamped to -maxSpeed
    expect(computeEdgeAutoScrollVelocity(-20, 0, 400, 56, 400)).toBe(-400);
    // Near bottom/right edge: positive velocity
    const nearEnd = computeEdgeAutoScrollVelocity(390, 0, 400, 56, 400);
    expect(nearEnd).toBeGreaterThan(0);
    // Past bottom/right edge: clamped to +maxSpeed
    expect(computeEdgeAutoScrollVelocity(420, 0, 400, 56, 400)).toBe(400);
  });
});
