import { describe, expect, it } from "vitest";
import { carnivalWindow, easterSunday, isCarnaval, isHalloween, isNatal, isNamorados } from "./calendar";
import { activeFestivity, FESTIVITIES_ENABLED, resolveFestivity, SEASONAL_THEMES } from "./registry";

function day(year: number, month: number, date: number): Date {
  return new Date(year, month - 1, date, 12);
}

describe("festive calendar", () => {
  it("computes Easter and the carnival Tuesday", () => {
    expect(easterSunday(2024).toDateString()).toBe(day(2024, 3, 31).toDateString());
    expect(easterSunday(2025).toDateString()).toBe(day(2025, 4, 20).toDateString());
    expect(easterSunday(2026).toDateString()).toBe(day(2026, 4, 5).toDateString());
    expect(carnivalWindow(2024).tuesday.toDateString()).toBe(day(2024, 2, 13).toDateString());
    expect(carnivalWindow(2025).tuesday.toDateString()).toBe(day(2025, 3, 4).toDateString());
    expect(carnivalWindow(2026).tuesday.toDateString()).toBe(day(2026, 2, 17).toDateString());
  });

  it("opens each festivity on its window and region", () => {
    expect(isNatal(day(2026, 12, 1))).toBe(true);
    expect(isNatal(day(2026, 11, 30))).toBe(false);
    expect(isNatal(day(2027, 1, 6))).toBe(true);
    expect(isNatal(day(2027, 1, 7))).toBe(false);
    expect(isHalloween(day(2026, 10, 31))).toBe(true);
    expect(isHalloween(day(2026, 11, 1))).toBe(false);
    expect(isCarnaval(carnivalWindow(2026).start)).toBe(true);
    expect(isCarnaval(carnivalWindow(2026).end)).toBe(true);
    expect(isCarnaval(day(2026, 2, 10))).toBe(false);
    expect(isNamorados(day(2026, 6, 12), "brasil")).toBe(true);
    expect(isNamorados(day(2026, 2, 14), "brasil")).toBe(false);
    expect(isNamorados(day(2026, 2, 14), "portugal")).toBe(true);
    expect(isNamorados(day(2026, 2, 14), "outro")).toBe(true);
    expect(isNamorados(day(2026, 6, 12), "portugal")).toBe(false);
  });
});

describe("seasonal registry", () => {
  it("resolves automatic windows and keeps a forced festivity", () => {
    expect(SEASONAL_THEMES.map((theme) => theme.id)).toEqual(["natal", "halloween", "namorados", "carnaval"]);
    expect(resolveFestivity("off", day(2026, 12, 15), "brasil")).toBeNull();
    expect(resolveFestivity("auto", day(2026, 12, 15), "brasil")).toBe("natal");
    expect(resolveFestivity("auto", day(2026, 10, 31), "portugal")).toBe("halloween");
    expect(resolveFestivity("auto", day(2026, 6, 12), "brasil")).toBe("namorados");
    expect(resolveFestivity("auto", day(2026, 2, 14), "portugal")).toBe("namorados");
    expect(resolveFestivity("auto", carnivalWindow(2026).tuesday, "brasil")).toBe("carnaval");
    expect(resolveFestivity("halloween", day(2026, 3, 1), "outro")).toBe("halloween");
    expect(FESTIVITIES_ENABLED).toBe(false);
    expect(activeFestivity("auto", day(2026, 12, 15), "brasil")).toBeNull();
    expect(activeFestivity("natal", day(2026, 3, 1), "outro")).toBeNull();
  });
});
