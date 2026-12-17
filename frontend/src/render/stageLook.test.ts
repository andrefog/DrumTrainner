import { describe, expect, it } from "vitest";
import { darkenHex, decorationClearsHud, decorationClearsRoad, markClearsRoad, mixHex, rgba, stagePalette } from "./stageLook";

describe("stage look", () => {
  it("gives each theme its own sky and keeps Infantil as the decorated one", () => {
    expect(stagePalette("escuro").decor).toBe(false);
    expect(stagePalette("claro").decor).toBe(false);
    expect(stagePalette("infantil").decor).toBe(true);
    expect(stagePalette("claro").skyTop).not.toBe(stagePalette("escuro").skyTop);
    expect(stagePalette("infantil").roadVeil).toBeNull();
    expect(stagePalette("escuro").laneAlpha).toBeGreaterThanOrEqual(0.18);
    expect(stagePalette("escuro").laneAlpha).toBeLessThanOrEqual(0.28);
    expect(stagePalette("claro").laneAlpha).toBeGreaterThan(stagePalette("escuro").laneAlpha);
    expect(stagePalette("infantil").laneAlpha).toBeGreaterThan(stagePalette("claro").laneAlpha);
    expect(stagePalette("infantil").laneAlpha).toBeLessThanOrEqual(0.55);
    expect(stagePalette("infantil").rowAlpha).toBeLessThan(0.5);
    expect(stagePalette("infantil").skyTop).toBe("#8ecbff");
    expect(darkenHex("#ff0000", 0.35)).toBe(mixHex("#ff0000", "#000000", 0.35));
  });

  it("mixes a faded note toward the sky neutral", () => {
    expect(rgba("#ff0000", 0.25)).toBe("rgba(255, 0, 0, 0.25)");
    expect(mixHex("#ff0000", "#000000", 0.5)).toBe("#800000");
  });

  it("keeps decorations off the road bed", () => {
    expect(decorationClearsRoad(10, 40, 80, 400, 20, 300)).toBe(true);
    expect(decorationClearsRoad(200, 40, 80, 400, 20, 300)).toBe(false);
    expect(decorationClearsRoad(200, 4, 80, 400, 20, 300)).toBe(true);
    expect(markClearsRoad(30, 40, 12, 80, 400, 20, 300)).toBe(true);
    expect(markClearsRoad(100, 40, 30, 80, 400, 20, 300)).toBe(false);
    expect(decorationClearsHud(40, 200, 800, 500)).toBe(false);
    expect(decorationClearsHud(700, 40, 800, 500)).toBe(true);
  });
});
