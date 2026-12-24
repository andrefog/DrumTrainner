import { describe, expect, it } from "vitest";
import { exerciseCards } from "./library";
import { drillsIn } from "./drills";

describe("drill catalog", () => {
  it("builds cards from the exercise library", () => {
    const cards = exerciseCards();
    expect(cards.length).toBeGreaterThan(30);
    expect(drillsIn("fills").some((card) => card.badge === "1 compasso")).toBe(true);
    expect(drillsIn("rudiments").length).toBeGreaterThan(0);
    expect(drillsIn("feet").length).toBeGreaterThan(0);
    expect(drillsIn("grooves").every((card) => card.bpm > 0 && card.meterLabel.includes("/"))).toBe(true);
  });
});
