import { describe, expect, it } from "vitest";
import {
  FRUSTRATED_MS,
  MISS_COOLDOWN_MS,
  accuracyExpression,
  initialMood,
  pickPlayMascot,
  stepMood,
} from "./mood";

describe("play mascot mood", () => {
  it("stays normal until there are enough graded notes", () => {
    expect(accuracyExpression(100, 0)).toBe("normal");
    expect(accuracyExpression(0, 3)).toBe("normal");
  });

  it("uses the accuracy bands once scoring has started", () => {
    expect(accuracyExpression(29, 4)).toBe("nervous");
    expect(accuracyExpression(30, 8)).toBe("normal");
    expect(accuracyExpression(69, 8)).toBe("normal");
    expect(accuracyExpression(70, 8)).toBe("animated");
    expect(accuracyExpression(89, 8)).toBe("animated");
    expect(accuracyExpression(90, 8)).toBe("rock");
  });

  it("shows frustrated for 2s, then the face from before the miss", () => {
    let clock = stepMood(initialMood(), 0, 80, 10, 0);
    expect(clock.shown).toBe("animated");
    clock = stepMood(clock, 100, 78, 11, 1);
    expect(clock.shown).toBe("frustrated");
    clock = stepMood(clock, 100 + FRUSTRATED_MS - 1, 78, 11, 1);
    expect(clock.shown).toBe("frustrated");
    clock = stepMood(clock, 100 + FRUSTRATED_MS, 78, 11, 1);
    expect(clock.shown).toBe("animated");
  });

  it("returns to a new accuracy band when that band changes during the miss face", () => {
    let clock = stepMood(initialMood(), 0, 80, 10, 0);
    clock = stepMood(clock, 50, 20, 10, 1);
    expect(clock.shown).toBe("frustrated");
    expect(clock.captured).toBe("animated");
    clock = stepMood(clock, 50 + FRUSTRATED_MS, 20, 10, 1);
    expect(clock.shown).toBe("nervous");
  });

  it("does not restart the miss face on every miss in a streak", () => {
    let clock = stepMood(initialMood(), 0, 80, 10, 0);
    clock = stepMood(clock, 0, 80, 10, 1);
    clock = stepMood(clock, 400, 70, 12, 3);
    expect(clock.shown).toBe("frustrated");
    expect(clock.holdUntil).toBe(FRUSTRATED_MS);
    clock = stepMood(clock, FRUSTRATED_MS, 70, 14, 5);
    expect(clock.shown).toBe("animated");
    clock = stepMood(clock, FRUSTRATED_MS + 100, 70, 15, 6);
    expect(clock.shown).toBe("animated");
    clock = stepMood(clock, MISS_COOLDOWN_MS, 70, 16, 7);
    expect(clock.shown).toBe("frustrated");
  });

  it("picks one of the three play mascots", () => {
    expect(pickPlayMascot(() => 0)).toBe("liz");
    expect(pickPlayMascot(() => 0.34)).toBe("hedgehog");
    expect(pickPlayMascot(() => 0.9)).toBe("metalhead");
  });
});
