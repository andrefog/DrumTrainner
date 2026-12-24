import { describe, expect, it } from "vitest";
import { MASCOT_MAX_SIZE, MASCOT_MIN_SIZE, computeViewportLayoutBudget } from "./viewportBudget";

describe("computeViewportLayoutBudget", () => {
  it("protects P0 on portrait smartphones (390x844 and 412x915): no aux sheet, no toggle, edge-dock HUD", () => {
    for (const [width, height] of [
      [390, 844],
      [412, 915],
    ]) {
      const budget = computeViewportLayoutBudget({
        width,
        height,
        mode: "rockband",
        auxSheetWanted: true,
        mascotEnabled: true,
      });

      expect(budget.orientation).toBe("portrait");
      expect(budget.compactHeader).toBe(true);
      expect(budget.canShowAuxSheet).toBe(false);
      expect(budget.showAuxSheetToggle).toBe(false);
      expect(budget.auxSheetVisible).toBe(false);
      expect(budget.visiblePane).toBe("highway");
      expect(budget.hudPlacement).toBe("edge-dock");
      expect(budget.mascotVisible).toBe(false);
      expect(budget.mascotSize).toBe(0);
    }
  });

  it("keeps dedicated full-screen staff mode (P0) always available even on portrait smartphones", () => {
    const budget = computeViewportLayoutBudget({
      width: 390,
      height: 844,
      mode: "staff",
      auxSheetWanted: false,
      mascotEnabled: true,
    });

    expect(budget.visiblePane).toBe("sheet");
    expect(budget.showAuxSheetToggle).toBe(false);
    expect(budget.mascotVisible).toBe(false);
  });

  it("enables 2-column split + toggle + compact header on landscape smartphones (844x390), degrading mascot to edge-dock", () => {
    const split = computeViewportLayoutBudget({
      width: 844,
      height: 390,
      mode: "rockband",
      auxSheetWanted: true,
      mascotEnabled: true,
    });

    expect(split.orientation).toBe("landscape");
    expect(split.compactHeader).toBe(true);
    expect(split.canShowAuxSheet).toBe(true);
    expect(split.showAuxSheetToggle).toBe(true);
    expect(split.auxSheetVisible).toBe(true);
    expect(split.visiblePane).toBe("both");
    expect(split.hudPlacement).toBe("edge-dock");
    expect(split.mascotVisible).toBe(false);

    // User can toggle aux sheet off while keeping toggle button visible; mascot stays edge-dock on 390px tall screen
    const highwayOnly = computeViewportLayoutBudget({
      width: 844,
      height: 390,
      mode: "rockband",
      auxSheetWanted: false,
      mascotEnabled: true,
    });

    expect(highwayOnly.showAuxSheetToggle).toBe(true);
    expect(highwayOnly.auxSheetVisible).toBe(false);
    expect(highwayOnly.visiblePane).toBe("highway");
    expect(highwayOnly.mascotVisible).toBe(false);
  });

  it("enables 2-column split and perspective-corner mascot on landscape tablets (1280x800 and 1366x900)", () => {
    for (const [width, height] of [
      [1280, 800],
      [1366, 900],
    ]) {
      const budget = computeViewportLayoutBudget({
        width,
        height,
        mode: "rockband",
        auxSheetWanted: true,
        mascotEnabled: true,
      });

      expect(budget.orientation).toBe("landscape");
      expect(budget.compactHeader).toBe(false);
      expect(budget.canShowAuxSheet).toBe(true);
      expect(budget.showAuxSheetToggle).toBe(true);
      expect(budget.auxSheetVisible).toBe(true);
      expect(budget.visiblePane).toBe("both");
      expect(budget.hudPlacement).toBe("perspective-corner");
      expect(budget.mascotVisible).toBe(true);
      expect(budget.mascotSize).toBeGreaterThanOrEqual(MASCOT_MIN_SIZE);
      expect(budget.mascotSize).toBeLessThanOrEqual(MASCOT_MAX_SIZE);
    }
  });

  it("disables aux sheet split on portrait tablets (800x1280) while fitting mascot cleanly in the upper-left triangle", () => {
    const budget = computeViewportLayoutBudget({
      width: 800,
      height: 1280,
      mode: "rockband",
      auxSheetWanted: true,
      mascotEnabled: true,
    });

    expect(budget.orientation).toBe("portrait");
    expect(budget.canShowAuxSheet).toBe(false);
    expect(budget.showAuxSheetToggle).toBe(false);
    expect(budget.visiblePane).toBe("highway");
    expect(budget.hudPlacement).toBe("perspective-corner");
    expect(budget.mascotVisible).toBe(true);
    expect(budget.mascotSize).toBeGreaterThanOrEqual(MASCOT_MIN_SIZE);
  });

  it("caps cleanly on desktop and ultrawide (1920x1080 and 2560x1080) and respects mascotEnabled=false", () => {
    const ultrawide = computeViewportLayoutBudget({
      width: 2560,
      height: 1080,
      mode: "rockband",
      auxSheetWanted: true,
      mascotEnabled: true,
    });

    expect(ultrawide.compactHeader).toBe(false);
    expect(ultrawide.visiblePane).toBe("both");
    expect(ultrawide.showAuxSheetToggle).toBe(true);
    expect(ultrawide.hudPlacement).toBe("perspective-corner");
    expect(ultrawide.mascotVisible).toBe(true);
    expect(ultrawide.mascotSize).toBe(MASCOT_MAX_SIZE);

    const adultTheme = computeViewportLayoutBudget({
      width: 2560,
      height: 1080,
      mode: "rockband",
      auxSheetWanted: true,
      mascotEnabled: false,
    });
    expect(adultTheme.mascotVisible).toBe(false);

    const melodics2D = computeViewportLayoutBudget({
      width: 1920,
      height: 1080,
      mode: "melodics",
      auxSheetWanted: true,
      mascotEnabled: true,
    });
    expect(melodics2D.visiblePane).toBe("both");
    expect(melodics2D.mascotVisible).toBe(false);
  });
});
