import { describe, expect, it } from "vitest";
import type { SessionSummary } from "../judge/scoring";
import { accuracyOf, isPlatinumAccuracy, judgmentLabel, rateAttempt, STAR_RULES, starsFor } from "./stars";
import type { GoalCriteria } from "./types";

const pass: GoalCriteria = { minStars: 2, minAccuracy: STAR_RULES[2], passesAtTarget: 1 };
const strict: GoalCriteria = { minStars: 3, minAccuracy: STAR_RULES[3], passesAtTarget: 1 };

describe("training stars and platinum mapping", () => {
  it("names Perfeito, Bom, Ruim, and Errou", () => {
    expect(judgmentLabel("perfect")).toBe("Perfeito");
    expect(judgmentLabel("good")).toBe("Bom");
    expect(judgmentLabel("poor")).toBe("Ruim");
    expect(judgmentLabel("miss")).toBe("Errou");
  });

  it("enforces exact star and platinum thresholds (29 -> 0, 30 -> 1, 60 -> 2, 90 -> 3, 100 -> platinum)", () => {
    expect(STAR_RULES).toEqual({ 1: 30, 2: 60, 3: 90 });

    expect(starsFor(0, 10)).toBe(0);
    expect(starsFor(29, 100)).toBe(0);
    expect(starsFor(30, 100)).toBe(1);
    expect(starsFor(59, 100)).toBe(1);
    expect(starsFor(60, 100)).toBe(2);
    expect(starsFor(89, 100)).toBe(2);
    expect(starsFor(90, 100)).toBe(3);
    expect(starsFor(99, 100)).toBe(3);
    expect(starsFor(100, 100)).toBe(3);

    expect(isPlatinumAccuracy(99, 100, 1)).toBe(false);
    expect(isPlatinumAccuracy(100, 100, 1)).toBe(false);
    expect(isPlatinumAccuracy(100, 0, 0)).toBe(false);
    expect(isPlatinumAccuracy(100, 100, 0)).toBe(true);
  });

  it("counts Perfeito, Bom, and Ruim as hits and Errou as error", () => {
    expect(rateAttempt(summary(0, 0, 0, 0, 100), pass)).toMatchObject({
      stars: 0,
      platinum: false,
      passed: false,
      accuracy: 0,
    });
    expect(rateAttempt(summary(29, 0, 0, 71), pass)).toMatchObject({
      stars: 0,
      platinum: false,
      accuracy: 29,
      passed: false,
    });
    expect(rateAttempt(summary(10, 10, 10, 70), pass)).toMatchObject({
      stars: 1,
      platinum: false,
      accuracy: 30,
      passed: false,
    });
    expect(rateAttempt(summary(20, 20, 20, 40), pass)).toMatchObject({
      stars: 2,
      platinum: false,
      accuracy: 60,
      passed: true,
    });
    expect(rateAttempt(summary(50, 20, 20, 10), pass)).toMatchObject({
      stars: 3,
      platinum: false,
      accuracy: 90,
      passed: true,
    });
    expect(rateAttempt(summary(6, 2, 2, 0), pass)).toMatchObject({
      stars: 3,
      platinum: true,
      accuracy: 100,
      passed: true,
    });

    // Even 199/200 (99.5%) must NOT round to 100% / Platinum when 1 miss occurred
    expect(accuracyOf({ perfect: 199, good: 0, poor: 0, miss: 1 })).toBe(99);
    expect(rateAttempt(summary(199, 0, 0, 1), pass)).toMatchObject({
      stars: 3,
      platinum: false,
      accuracy: 99,
    });
  });

  it("keeps percentages out of the child message and shows them for the adult view", () => {
    for (const review of [
      rateAttempt(summary(0, 0, 0, 0), pass),
      rateAttempt(summary(1, 0, 0, 9), pass),
      rateAttempt(summary(9, 0, 0, 1), pass),
      rateAttempt(summary(10, 0, 0, 0), pass),
    ]) {
      expect(review.message).not.toMatch(/%|\d/);
      expect(review.accuracyLabel).toBe(`${review.accuracy}% de acerto`);
    }
  });

  it("does not trust a mismatched accuracy field and honors a stricter goal", () => {
    const review = rateAttempt(summary(0, 0, 0, 10, 100), pass);
    expect(review.stars).toBe(0);
    expect(review.platinum).toBe(false);
    expect(review.accuracy).toBe(0);
    expect(rateAttempt(summary(7, 0, 0, 3), strict).passed).toBe(false);
  });
});

function summary(
  perfect: number,
  good: number,
  poor: number,
  miss: number,
  accuracy?: number,
): SessionSummary {
  const total = perfect + good + poor + miss;
  const computed = total ? Math.round((100 * (perfect + good + poor)) / total) : 100;
  return {
    score: 0,
    accuracy: accuracy ?? computed,
    perfect,
    good,
    poor,
    miss,
    maxCombo: 0,
    averageMs: 0,
    tendency: "no tempo",
  };
}
