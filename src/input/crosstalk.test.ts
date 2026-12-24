import { describe, expect, it } from "vitest";
import { CrosstalkFilter } from "./crosstalk";

describe("CrosstalkFilter", () => {
  it("ignores a very weak neighboring pad hit arriving right after a strong hit", () => {
    const filter = new CrosstalkFilter();
    expect(filter.evaluate("kick", 110, 1000)).toBeNull();
    expect(filter.evaluate("tom_high", 18, 1012)).toBe("crosstalk");
    // Same-timestamp simultaneous vibration is also suppressed
    expect(filter.evaluate("crash", 14, 1000)).toBe("crosstalk");
  });

  it("allows intentional simultaneous normal hits on another pad", () => {
    const filter = new CrosstalkFilter();
    expect(filter.evaluate("kick", 110, 1000)).toBeNull();
    expect(filter.evaluate("hihat_closed", 75, 1004)).toBeNull();
    expect(filter.evaluate("snare", 92, 1006)).toBeNull();
  });

  it("allows solo soft ghost notes when no other pad was struck hard recently", () => {
    const filter = new CrosstalkFilter();
    expect(filter.evaluate("snare", 18, 1000)).toBeNull();
    // Even after an earlier strong hit once the crosstalk window has passed
    expect(filter.evaluate("kick", 115, 2000)).toBeNull();
    expect(filter.evaluate("snare", 20, 2050)).toBeNull();
  });

  it("preserves the stronger active pad across simultaneous hits so crosstalk is still caught", () => {
    const filter = new CrosstalkFilter();
    expect(filter.evaluate("kick", 115, 1000)).toBeNull();
    expect(filter.evaluate("hihat_closed", 65, 1003)).toBeNull();
    // 26 > 65 * 0.35 (22.75), but 26 <= 115 * 0.35 (40.25) and <= weakMaxVel (28)
    expect(filter.evaluate("tom_mid", 26, 1015)).toBe("crosstalk");
  });

  it("ignores weak accidental hi-hat pedal chicks from a resting foot", () => {
    const filter = new CrosstalkFilter();
    expect(filter.evaluate("hihat_pedal", 15, 1000)).toBe("hihat_pedal");
    expect(filter.evaluate("hihat_pedal", 42, 1200)).toBe("hihat_pedal");
  });

  it("ignores closing hi-hat pedal chicks right after striking the hi-hat, while allowing deliberate chicks", () => {
    const filter = new CrosstalkFilter();
    expect(filter.evaluate("hihat_open", 90, 1000)).toBeNull();
    // Foot closes hi-hat 30ms later at medium velocity
    expect(filter.evaluate("hihat_pedal", 65, 1030)).toBe("hihat_pedal");
    // Deliberate firm pedal chick away from stick strikes passes normally
    expect(filter.evaluate("hihat_pedal", 75, 1250)).toBeNull();
    // Very strong intentional chick even near a stick strike passes
    expect(filter.evaluate("hihat_closed", 85, 2000)).toBeNull();
    expect(filter.evaluate("hihat_pedal", 105, 2020)).toBeNull();
  });

  it("passes all hits unchanged when disabled and clears state on reset", () => {
    const filter = new CrosstalkFilter();
    filter.setEnabled(false);
    expect(filter.evaluate("kick", 120, 1000)).toBeNull();
    expect(filter.evaluate("tom_high", 10, 1005)).toBeNull();
    expect(filter.evaluate("hihat_pedal", 12, 1010)).toBeNull();

    filter.setEnabled(true);
    expect(filter.evaluate("kick", 120, 2000)).toBeNull();
    filter.reset();
    expect(filter.evaluate("tom_high", 15, 2005)).toBeNull();
  });
});
