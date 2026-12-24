import { describe, expect, it } from "vitest";
import {
  classifyHitDelta,
  getHitWindows,
  HIT_WINDOWS,
  hitWindowPresetForExperienceMode,
  hitWindowPresetForKind,
  hitWindowPresetForTheme,
  JUDGMENT_DISPLAY,
} from "./hitWindows";

describe("unified hit windows (Main Game + Aprender + Treinos)", () => {
  it("enforces exact Adult boundaries for Perfeito, Bom, Ruim, and Errou", () => {
    const w = getHitWindows("adult");
    expect(w).toEqual({ perfectMs: 45, goodMs: 100, poorMs: 160 });

    // Perfeito (<= 45 ms)
    expect(classifyHitDelta(0, "adult")).toBe("perfect");
    expect(classifyHitDelta(45, "adult")).toBe("perfect");
    expect(classifyHitDelta(-45, "adult")).toBe("perfect");

    // Bom (45 < |d| <= 100 ms)
    expect(classifyHitDelta(45.1, "adult")).toBe("good");
    expect(classifyHitDelta(-45.1, "adult")).toBe("good");
    expect(classifyHitDelta(100, "adult")).toBe("good");
    expect(classifyHitDelta(-100, "adult")).toBe("good");

    // Ruim (100 < |d| <= 160 ms)
    expect(classifyHitDelta(100.1, "adult")).toBe("poor");
    expect(classifyHitDelta(-100.1, "adult")).toBe("poor");
    expect(classifyHitDelta(160, "adult")).toBe("poor");
    expect(classifyHitDelta(-160, "adult")).toBe("poor");

    // Errou (> 160 ms)
    expect(classifyHitDelta(160.1, "adult")).toBe("miss");
    expect(classifyHitDelta(-160.1, "adult")).toBe("miss");
    expect(classifyHitDelta(Number.NaN, "adult")).toBe("miss");
    expect(classifyHitDelta(Number.POSITIVE_INFINITY, "adult")).toBe("miss");
  });

  it("enforces exact Kid (Infantil) boundaries with wider tolerance across all 3 hit tiers", () => {
    const w = getHitWindows("kid");
    expect(w).toEqual({ perfectMs: 70, goodMs: 135, poorMs: 210 });
    expect(HIT_WINDOWS.kid.perfectMs).toBeGreaterThan(HIT_WINDOWS.adult.perfectMs);
    expect(HIT_WINDOWS.kid.goodMs).toBeGreaterThan(HIT_WINDOWS.adult.goodMs);
    expect(HIT_WINDOWS.kid.poorMs).toBeGreaterThan(HIT_WINDOWS.adult.poorMs);

    // Perfeito (<= 70 ms)
    expect(classifyHitDelta(0, "kid")).toBe("perfect");
    expect(classifyHitDelta(70, "kid")).toBe("perfect");
    expect(classifyHitDelta(-70, "kid")).toBe("perfect");

    // Bom (70 < |d| <= 135 ms)
    expect(classifyHitDelta(70.1, "kid")).toBe("good");
    expect(classifyHitDelta(-135, "kid")).toBe("good");

    // Ruim (135 < |d| <= 210 ms)
    expect(classifyHitDelta(135.1, "kid")).toBe("poor");
    expect(classifyHitDelta(-210, "kid")).toBe("poor");

    // Errou (> 210 ms)
    expect(classifyHitDelta(210.1, "kid")).toBe("miss");
    expect(classifyHitDelta(-210.1, "kid")).toBe("miss");
  });

  it("maps themes, experience modes, profile kinds, and PT-BR labels cleanly", () => {
    expect(hitWindowPresetForTheme("kids-sky")).toBe("kid");
    expect(hitWindowPresetForTheme("kids-pink-pop")).toBe("kid");
    expect(hitWindowPresetForTheme("studio-dark")).toBe("adult");
    expect(hitWindowPresetForTheme("studio-light")).toBe("adult");
    expect(hitWindowPresetForExperienceMode("kids")).toBe("kid");
    expect(hitWindowPresetForExperienceMode("adult")).toBe("adult");
    expect(hitWindowPresetForKind("kid")).toBe("kid");
    expect(hitWindowPresetForKind("adult")).toBe("adult");

    expect(JUDGMENT_DISPLAY.perfect.label).toBe("Perfeito");
    expect(JUDGMENT_DISPLAY.good.label).toBe("Bom");
    expect(JUDGMENT_DISPLAY.poor.label).toBe("Ruim");
    expect(JUDGMENT_DISPLAY.miss.label).toBe("Errou");
  });
});
