import { describe, expect, it } from "vitest";
import { getHighwayTrapezoid } from "../render/arcadePads";
import {
  HUD_SLOT_MAX_WIDTH,
  HUD_SLOT_MIN_WIDTH,
  HUD_SLOT_PAD_X,
  HUD_SLOT_SAFETY_GAP,
  computePerspectiveHudSlot,
  highwayLeftEdgeX,
} from "./perspectiveHudSlot";

const STAGE_SCENARIOS = [
  { name: "smartphone portrait 390x844 (stage)", w: 390, h: 680, lanes: 6, expectCorner: false },
  { name: "smartphone portrait 412x915 (stage)", w: 412, h: 750, lanes: 6, expectCorner: false },
  { name: "smartphone landscape 844x390 split (stage)", w: 480, h: 280, lanes: 6, expectCorner: false },
  { name: "smartphone landscape 844x390 solo (stage)", w: 844, h: 280, lanes: 6, expectCorner: false },
  { name: "tablet 1280x800 split (stage)", w: 740, h: 640, lanes: 6, expectCorner: true },
  { name: "tablet 13\" 1366x900 split (stage)", w: 800, h: 740, lanes: 6, expectCorner: true },
  { name: "tablet 13\" 1366x900 solo (stage)", w: 1366, h: 740, lanes: 6, expectCorner: true },
  { name: "desktop 16:9 1920x1080 split (stage)", w: 1140, h: 920, lanes: 6, expectCorner: true },
  { name: "desktop 16:9 1920x1080 solo (stage)", w: 1920, h: 920, lanes: 6, expectCorner: true },
  { name: "ultrawide 2560x1080 split (stage)", w: 1520, h: 920, lanes: 6, expectCorner: true },
  { name: "ultrawide 2560x1080 solo (stage)", w: 2560, h: 920, lanes: 4, expectCorner: true },
] as const;

describe("computePerspectiveHudSlot", () => {
  it("strictly guarantees zero overlap (x <= x_edge(y) - safetyGap) across all resolutions and lane counts", () => {
    for (const s of STAGE_SCENARIOS) {
      const trapezoid = getHighwayTrapezoid(s.w, s.h, s.lanes);
      const slot = computePerspectiveHudSlot({
        trapezoid,
        stageWidth: s.w,
        stageHeight: s.h,
      });

      const leftEdge = {
        xTop: trapezoid.topLeft.x,
        yTop: trapezoid.topLeft.y,
        xBot: trapezoid.bottomLeft.x,
        yBot: trapezoid.bottomLeft.y,
      };

      if (!s.expectCorner) {
        expect(slot.placement, s.name).toBe("edge-dock");
        expect(slot.width, s.name).toBe(0);
        expect(slot.height, s.name).toBe(0);
        continue;
      }

      expect(slot.placement, s.name).toBe("perspective-corner");
      expect(slot.width, s.name).toBeGreaterThanOrEqual(HUD_SLOT_MIN_WIDTH);
      expect(slot.width, s.name).toBeLessThanOrEqual(HUD_SLOT_MAX_WIDTH);
      expect(slot.top + slot.height, s.name).toBeLessThanOrEqual(s.h);

      // Mascot bottom-right corner must stay strictly clear of slanted left rail
      const railAtMascotBottom = highwayLeftEdgeX(leftEdge, slot.bounds.mascotBottomY);
      expect(slot.bounds.mascotRightX, `${s.name} mascot`).toBeLessThanOrEqual(
        railAtMascotBottom - HUD_SLOT_SAFETY_GAP + 1e-6,
      );

      // Lower bar/combo bottom-right corner must also stay strictly clear of slanted left rail
      const railAtFooterBottom = highwayLeftEdgeX(leftEdge, slot.bounds.footerBottomY);
      expect(slot.bounds.footerRightX, `${s.name} footer`).toBeLessThanOrEqual(
        railAtFooterBottom - HUD_SLOT_SAFETY_GAP + 1e-6,
      );

      // Top-right corner must stay strictly clear of horizon corner
      expect(slot.left + slot.width, `${s.name} topRight`).toBeLessThanOrEqual(
        leftEdge.xTop - HUD_SLOT_SAFETY_GAP + 1e-6,
      );
    }
  });

  it("exploits the upper-left perspective triangle far beyond the rectangular base margin", () => {
    for (const [w, h] of [
      [800, 740], // 13" tablet split
      [1366, 740], // 13" tablet solo
      [1140, 920], // desktop 16:9 split
      [1520, 920], // ultrawide split
    ]) {
      const trapezoid = getHighwayTrapezoid(w, h, 6);
      const rectangularBaseMargin = trapezoid.bottomLeft.x - HUD_SLOT_PAD_X;
      const slot = computePerspectiveHudSlot({
        trapezoid,
        stageWidth: w,
        stageHeight: h,
      });

      expect(slot.placement).toBe("perspective-corner");
      expect(slot.width).toBeGreaterThan(rectangularBaseMargin * 2);
    }
  });

  it("caps width cleanly at maxWidth on ultrawide screens", () => {
    const trapezoid = getHighwayTrapezoid(2560, 920, 6);
    const slot = computePerspectiveHudSlot({
      trapezoid,
      stageWidth: 2560,
      stageHeight: 920,
    });

    expect(slot.placement).toBe("perspective-corner");
    expect(slot.width).toBe(HUD_SLOT_MAX_WIDTH);
    expect(slot.rawMaxWidth).toBeGreaterThan(HUD_SLOT_MAX_WIDTH);
  });

  it("computes an exact symmetric right-side slot when side='right'", () => {
    const w = 1366;
    const h = 740;
    const trapezoid = getHighwayTrapezoid(w, h, 6);
    const leftSlot = computePerspectiveHudSlot({ trapezoid, stageWidth: w, stageHeight: h, side: "left" });
    const rightSlot = computePerspectiveHudSlot({ trapezoid, stageWidth: w, stageHeight: h, side: "right" });

    expect(rightSlot.placement).toBe(leftSlot.placement);
    expect(rightSlot.width).toBe(leftSlot.width);
    expect(rightSlot.left).toBe(w - HUD_SLOT_PAD_X - rightSlot.width);

    // Right slot's left edge at mascot bottom must stay strictly right of the right slanted rail
    const spanY = trapezoid.bottomRight.y - trapezoid.topRight.y;
    const rightEdgeAtMascot =
      trapezoid.topRight.x +
      ((trapezoid.bottomRight.x - trapezoid.topRight.x) / spanY) *
        Math.max(0, rightSlot.bounds.mascotBottomY - trapezoid.topRight.y);
    expect(rightSlot.left).toBeGreaterThanOrEqual(rightEdgeAtMascot + HUD_SLOT_SAFETY_GAP - 1e-6);
  });
});
