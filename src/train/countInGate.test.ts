import { describe, expect, it } from "vitest";
import { CountInGate } from "./CountInGate";
import { countInClicks, scheduleCountIn, type CountInView } from "./countIn";

describe("CountInGate", () => {
  it("holds the classic labels until the downbeat", () => {
    const gate = new CountInGate();
    gate.arm(view());
    expect(gate.counting).toBe(true);
    expect(gate.armed).toBe(false);
    expect(gate.labelAt(10)).toBe("1 ...");
    expect(gate.labelAt(13.6)).toBe("4!");
    expect(gate.advance(13.9, 13.9)).toBe(true);
    expect(gate.advance(13.9, 13.9)).toBe(false);
    expect(gate.advance(14, 14)).toBe(true);
    expect(gate.counting).toBe(false);
    expect(gate.labelAt(14.1)).toBeNull();
    expect(gate.view).toBeNull();
  });

  it("re-arms only when the player cancels", () => {
    const gate = new CountInGate();
    gate.armed = false;
    gate.counting = true;
    gate.stopCounting();
    expect(gate.armed).toBe(false);
    expect(gate.view).toBeNull();
    gate.cancel();
    expect(gate.armed).toBe(true);
    expect(gate.counting).toBe(false);
  });
});

function view(): CountInView {
  const clicks = scheduleCountIn(countInClicks(4, "classic"), 10, 0.5);
  return {
    clicks,
    origin: 10,
    beatSec: 0.5,
    downbeat: 14,
    spanBeats: 8,
    beatsPerBar: 4,
    style: "classic",
  };
}
