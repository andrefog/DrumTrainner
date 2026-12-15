import type { HitClass } from "../judge/scoring";
import { Scoreboard, type SessionSummary } from "../judge/scoring";
import { COPY } from "./copy";
import type { GoalCriteria, StarRating } from "./types";

/** Accuracy bands over the existing scoreboard (Perfeito = 1, Bom = 0.5, Erro = 0). */
export const STAR_RULES = { 1: 45, 2: 70, 3: 90 } as const;

export type AttemptReview = {
  stars: StarRating;
  passed: boolean;
  /** Encouraging line for the child. No percentage. */
  message: string;
  /** Adult / Pro view. */
  accuracy: number;
  accuracyLabel: string;
  perfect: number;
  good: number;
  miss: number;
};

export function judgmentLabel(kind: HitClass): string {
  if (kind === "perfect") return COPY.judgment.perfect;
  if (kind === "good") return COPY.judgment.good;
  return COPY.judgment.miss;
}

/** Reuses `Scoreboard.accuracy` so the star bands cannot drift from the judge. */
export function accuracyOf(summary: Pick<SessionSummary, "perfect" | "good" | "miss">): number {
  const total = summary.perfect + summary.good + summary.miss;
  if (total <= 0) return 0;
  const board = new Scoreboard();
  board.perfect = summary.perfect;
  board.good = summary.good;
  board.miss = summary.miss;
  return board.accuracy();
}

export function starsFor(accuracy: number, total: number): StarRating {
  if (total <= 0 || !Number.isFinite(accuracy)) return 0;
  if (accuracy >= STAR_RULES[3]) return 3;
  if (accuracy >= STAR_RULES[2]) return 2;
  if (accuracy >= STAR_RULES[1]) return 1;
  return 0;
}

export function rateAttempt(
  summary: Pick<SessionSummary, "perfect" | "good" | "miss" | "accuracy">,
  goal: GoalCriteria,
): AttemptReview {
  const perfect = count(summary.perfect);
  const good = count(summary.good);
  const miss = count(summary.miss);
  const total = perfect + good + miss;
  const accuracy = accuracyOf({ perfect, good, miss });
  const stars = starsFor(accuracy, total);
  const message = total <= 0 ? COPY.stars.empty : COPY.stars[stars];
  return {
    stars,
    passed: stars >= goal.minStars && total > 0,
    message,
    accuracy,
    accuracyLabel: COPY.pro.accuracy(accuracy),
    perfect,
    good,
    miss,
  };
}

function count(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.round(value);
}
