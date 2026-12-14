import { describe, expect, it } from "vitest";
import type { SessionSummary } from "../judge/scoring";
import { judgmentLabel, rateAttempt, STAR_RULES } from "./stars";
import type { GoalCriteria } from "./types";

const pass: GoalCriteria = { minStars: 2, minAccuracy: STAR_RULES[2], passesAtTarget: 1 };
const strict: GoalCriteria = { minStars: 3, minAccuracy: STAR_RULES[3], passesAtTarget: 1 };

describe("kid star mapping", () => {
  it("names Perfeito, Bom, and Erro", () => {
    expect(judgmentLabel("perfect")).toBe("Perfeito");
    expect(judgmentLabel("good")).toBe("Bom");
    expect(judgmentLabel("miss")).toBe("Erro");
  });

  it("maps an empty take and the accuracy bands to 0–3 stars", () => {
    expect(rateAttempt(summary(0, 0, 0, 100), pass)).toMatchObject({ stars: 0, passed: false, accuracy: 0 });
    expect(rateAttempt(summary(4, 0, 6), pass).stars).toBe(0);
    expect(rateAttempt(summary(4, 1, 5), pass)).toMatchObject({ stars: 1, accuracy: 45, passed: false });
    expect(rateAttempt(summary(7, 0, 3), pass)).toMatchObject({ stars: 2, accuracy: 70, passed: true });
    expect(rateAttempt(summary(9, 0, 1), pass)).toMatchObject({ stars: 3, accuracy: 90, passed: true });
  });

  it("keeps percentages out of the child message and shows them for the adult view", () => {
    for (const review of [rateAttempt(summary(0, 0, 0), pass), rateAttempt(summary(1, 0, 9), pass), rateAttempt(summary(10, 0, 0), pass)]) {
      expect(review.message).not.toMatch(/%|\d/);
      expect(review.accuracyLabel).toBe(`${review.accuracy}% de acerto`);
    }
  });

  it("does not trust a mismatched accuracy field and honors a stricter goal", () => {
    const review = rateAttempt(summary(0, 0, 10, 100), pass);
    expect(review.stars).toBe(0);
    expect(review.accuracy).toBe(0);
    expect(rateAttempt(summary(7, 0, 3), strict).passed).toBe(false);
  });
});

function summary(perfect: number, good: number, miss: number, accuracy?: number): SessionSummary {
  const total = perfect + good + miss;
  const computed = total ? Math.round((100 * (perfect + good * 0.5)) / total) : 100;
  return {
    score: 0,
    accuracy: accuracy ?? computed,
    perfect,
    good,
    miss,
    maxCombo: 0,
    averageMs: 0,
    tendency: "no tempo",
  };
}
