import { describe, expect, it } from "vitest";
import { THEME_IDS, THEMES, contrastRatio, themeTextPairs } from "./themes";

describe("themes", () => {
  it("keeps text and controls at WCAG AA in every theme", () => {
    for (const id of THEME_IDS) {
      for (const pair of themeTextPairs(THEMES[id])) {
        expect(contrastRatio(pair.fg, pair.bg), `${id} ${pair.name}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
