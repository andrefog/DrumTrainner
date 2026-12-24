import { JUDGMENT_DISPLAY } from "../judge/hitWindows";
import type { HitClass, SessionSummary } from "../judge/scoring";
import { COPY } from "./copy";
import type { GoalCriteria, StarRating } from "./types";

/**
 * Unified Training & Learn star accuracy thresholds:
 * - < 30%: 0 stars
 * - 30%..59%: 1 star
 * - 60%..89%: 2 stars
 * - 90%..99%: 3 stars
 * - 100% (with zero misses): Platinum (3 stars + pulsing platinum star)
 */
export const STAR_RULES = { 1: 30, 2: 60, 3: 90 } as const;
export const PLATINUM_ACCURACY = 100 as const;

export type AttemptReview = {
  stars: StarRating;
  /** True when the player cleared the drill/lesson with 100% hit rate (zero misses). */
  platinum: boolean;
  passed: boolean;
  /** Encouraging line for the child. No percentage or digits. */
  message: string;
  /** Adult / Pro view. */
  accuracy: number;
  accuracyLabel: string;
  perfect: number;
  good: number;
  poor: number;
  miss: number;
};

export function judgmentLabel(kind: HitClass): string {
  return JUDGMENT_DISPLAY[kind]?.label ?? COPY.judgment.miss;
}

/**
 * Training hit-rate accuracy (0–100):
 * Perfeito, Bom, and Ruim all count as hits; Errou counts as a miss.
 * Never rounds up to 100% when any miss occurred so Platinum strictly requires 0 misses.
 */
export function accuracyOf(
  summary: Pick<SessionSummary, "perfect" | "good" | "poor" | "miss">,
): number {
  const perfect = count(summary.perfect);
  const good = count(summary.good);
  const poor = count(summary.poor ?? 0);
  const miss = count(summary.miss);
  const hits = perfect + good + poor;
  const total = hits + miss;
  if (total <= 0) return 0;
  const pct = Math.round((100 * hits) / total);
  if (miss > 0 && pct >= 100) return 99;
  return pct;
}

export function starsFor(accuracy: number, total: number): StarRating {
  if (total <= 0 || !Number.isFinite(accuracy)) return 0;
  if (accuracy >= STAR_RULES[3]) return 3;
  if (accuracy >= STAR_RULES[2]) return 2;
  if (accuracy >= STAR_RULES[1]) return 1;
  return 0;
}

export function isPlatinumAccuracy(accuracy: number, total: number, miss?: number): boolean {
  if (total <= 0 || !Number.isFinite(accuracy)) return false;
  if (miss !== undefined && miss > 0) return false;
  return accuracy >= PLATINUM_ACCURACY;
}

export function rateAttempt(
  summary: Pick<SessionSummary, "perfect" | "good" | "poor" | "miss" | "accuracy">,
  goal: GoalCriteria,
): AttemptReview {
  const perfect = count(summary.perfect);
  const good = count(summary.good);
  const poor = count(summary.poor ?? 0);
  const miss = count(summary.miss);
  const total = perfect + good + poor + miss;
  const accuracy = accuracyOf({ perfect, good, poor, miss });
  const stars = starsFor(accuracy, total);
  const platinum = isPlatinumAccuracy(accuracy, total, miss);
  const message =
    total <= 0
      ? COPY.stars.empty
      : platinum
        ? COPY.stars.platinum
        : COPY.stars[stars];
  return {
    stars,
    platinum,
    passed: stars >= goal.minStars && total > 0,
    message,
    accuracy,
    accuracyLabel: COPY.pro.accuracy(accuracy),
    perfect,
    good,
    poor,
    miss,
  };
}

function count(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.round(value);
}
