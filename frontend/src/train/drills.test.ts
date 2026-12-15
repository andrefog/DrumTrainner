import { describe, expect, it } from "vitest";
import { PRESETS } from "../score/presets";
import { DRILL_CATEGORIES, DRILL_META, drillCards, drillsIn } from "./drills";

describe("drill catalog", () => {
  it("builds every card from preset data", () => {
    const cards = drillCards();
    expect(cards).toHaveLength(DRILL_META.length);
    for (const card of cards) {
      expect(PRESETS[card.id]?.title).toBe(card.title);
      expect(PRESETS[card.id]?.bpm).toBe(card.bpm);
    }
    expect(DRILL_CATEGORIES.map((item) => item.id)).toEqual(["grooves", "fills", "rudiments", "feet"]);
    expect(drillsIn("fills")[0]?.badge).toBe("virada 1 compasso");
    expect(drillsIn("rudiments").length).toBeGreaterThan(0);
    expect(drillsIn("feet").length).toBeGreaterThan(0);
  });
});
