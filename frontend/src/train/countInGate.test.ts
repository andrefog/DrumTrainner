import { describe, expect, it } from "vitest";
import { CountInGate } from "./CountInGate";

describe("CountInGate", () => {
  it("schedules four clicks and steps the on-screen beat until the downbeat", () => {
    const clicks: { when: number; accent: boolean }[] = [];
    const gate = new CountInGate();
    const downbeat = gate.schedule(10, 120, 1, (when, accent) => clicks.push({ when, accent }));
    expect(clicks.map((click) => click.when)).toEqual([10.05, 10.55, 11.05, 11.55]);
    expect(clicks[0]?.accent).toBe(true);
    expect(downbeat).toBeCloseTo(12.05);
    expect(gate.counting).toBe(true);
    expect(gate.armed).toBe(false);
    expect(gate.visible(10.05)).toBe(1);
    expect(gate.visible(11.6)).toBe(4);
    expect(gate.advance(12.04, 12.04)).toBe(true);
    expect(gate.advance(12.04, 12.04)).toBe(false);
    expect(gate.advance(12.05, 12.05)).toBe(true);
    expect(gate.counting).toBe(false);
    expect(gate.visible(12.1)).toBeNull();
    expect(gate.settle()).toBe(false);
  });

  it("re-arms only when the player cancels", () => {
    const gate = new CountInGate();
    gate.armed = false;
    gate.counting = true;
    gate.stopCounting();
    expect(gate.armed).toBe(false);
    gate.cancel();
    expect(gate.armed).toBe(true);
    expect(gate.counting).toBe(false);
  });
});
