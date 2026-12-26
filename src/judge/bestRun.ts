import type { JudgeDifficultyId } from "./difficulty";
import type { SessionSummary } from "./scoring";
import type { ExperienceMode } from "../theme/themes";

export type BestRunCounts = {
  perfect: number;
  good: number;
  bad: number;
  miss: number;
};

export type BestRun = {
  score: number;
  accuracy: number;
  maxCombo: number;
  counts: BestRunCounts;
  playedAt: number;
};

export type BestRunStatus = "first" | "new-record" | "tied" | "kept-best" | "partial";

export type BestRunDeltas = {
  score: number;
  accuracy: number;
  maxCombo: number;
  counts: BestRunCounts;
};

export type BestRunComparison = {
  status: BestRunStatus;
  current: BestRun;
  /** Stored record read strictly BEFORE saving the current run (`null` on 1st run). */
  previousBest: BestRun | null;
  /** Record that remains stored AFTER evaluating this run. */
  savedBest: BestRun | null;
  /** True when the current run was persisted as the new/initial record. */
  didSave: boolean;
  /** Signed differences (`current - previousBest`), or `null` when `previousBest == null`. */
  deltas: BestRunDeltas | null;
};

/**
 * Stable persistence key scoped to song + experience mode + judge difficulty.
 * Profile scoping is provided by storing the map directly on `PlayerProfile.bestRuns`.
 */
export function bestRunKey(input: {
  songId: string;
  experienceMode: ExperienceMode;
  judgeDifficulty: JudgeDifficultyId;
}): string {
  const safeSong = input.songId.trim() || "unknown";
  return `${safeSong}::${input.experienceMode}::${input.judgeDifficulty}`;
}

export function summaryToBestRun(summary: SessionSummary, playedAt = Date.now()): BestRun {
  return {
    score: clampInt(summary.score, 0, 100_000_000),
    accuracy: clampInt(summary.accuracy, 0, 100),
    maxCombo: clampInt(summary.maxCombo, 0, 100_000),
    counts: {
      perfect: clampInt(summary.perfect, 0, 100_000),
      good: clampInt(summary.good, 0, 100_000),
      bad: clampInt(summary.poor ?? 0, 0, 100_000),
      miss: clampInt(summary.miss, 0, 100_000),
    },
    playedAt: Number.isFinite(playedAt) && playedAt > 0 ? Math.round(playedAt) : Date.now(),
  };
}

/**
 * Determine whether a finished run represents the full song (eligible to establish or
 * overwrite the full-song BestRun record) vs. a partial excerpt / active loop.
 */
export function isFullSongRunEligible(input: {
  summary: SessionSummary;
  hasManualSelection: boolean;
  hasLoopMarks: boolean;
  eligibleNoteCount: number;
}): boolean {
  if (input.hasManualSelection || input.hasLoopMarks) return false;
  const judged =
    (input.summary.perfect || 0) +
    (input.summary.good || 0) +
    (input.summary.poor ?? 0) +
    (input.summary.miss || 0);
  if (judged <= 0) return false;
  if (input.eligibleNoteCount > 0) {
    const minExpected = Math.ceil(input.eligibleNoteCount * 0.8);
    if (judged < minExpected) return false;
  }
  return true;
}

/**
 * Compare a newly finished run against `previousBest` (read BEFORE saving).
 * Tie-break order: higher `score` -> higher `accuracy` -> higher `maxCombo`.
 */
export function evaluateBestRun(
  current: BestRun,
  previousBest: BestRun | null,
  eligibleForRecord = true,
): BestRunComparison {
  const deltas: BestRunDeltas | null = previousBest
    ? {
        score: current.score - previousBest.score,
        accuracy: current.accuracy - previousBest.accuracy,
        maxCombo: current.maxCombo - previousBest.maxCombo,
        counts: {
          perfect: current.counts.perfect - previousBest.counts.perfect,
          good: current.counts.good - previousBest.counts.good,
          bad: current.counts.bad - previousBest.counts.bad,
          miss: current.counts.miss - previousBest.counts.miss,
        },
      }
    : null;

  if (!eligibleForRecord) {
    return {
      status: "partial",
      current,
      previousBest,
      savedBest: previousBest,
      didSave: false,
      deltas,
    };
  }

  if (!previousBest) {
    return {
      status: "first",
      current,
      previousBest: null,
      savedBest: current,
      didSave: true,
      deltas: null,
    };
  }

  const cmp = compareRuns(current, previousBest);
  if (cmp > 0) {
    return {
      status: "new-record",
      current,
      previousBest,
      savedBest: current,
      didSave: true,
      deltas,
    };
  }
  if (cmp === 0) {
    return {
      status: "tied",
      current,
      previousBest,
      savedBest: previousBest,
      didSave: false,
      deltas,
    };
  }
  return {
    status: "kept-best",
    current,
    previousBest,
    savedBest: previousBest,
    didSave: false,
    deltas,
  };
}

function compareRuns(a: BestRun, b: BestRun): number {
  if (a.score !== b.score) return a.score > b.score ? 1 : -1;
  if (a.accuracy !== b.accuracy) return a.accuracy > b.accuracy ? 1 : -1;
  if (a.maxCombo !== b.maxCombo) return a.maxCombo > b.maxCombo ? 1 : -1;
  return 0;
}

export function sanitizeBestRun(value: unknown): BestRun | null {
  if (!isRecord(value)) return null;
  const rawCounts = isRecord(value.counts) ? value.counts : null;
  if (!rawCounts) return null;
  return {
    score: clampInt(value.score, 0, 100_000_000),
    accuracy: clampInt(value.accuracy, 0, 100),
    maxCombo: clampInt(value.maxCombo, 0, 100_000),
    counts: {
      perfect: clampInt(rawCounts.perfect, 0, 100_000),
      good: clampInt(rawCounts.good, 0, 100_000),
      bad: clampInt(rawCounts.bad, 0, 100_000),
      miss: clampInt(rawCounts.miss, 0, 100_000),
    },
    playedAt: clampInt(value.playedAt, 0, 9_999_999_999_999),
  };
}

export function sanitizeBestRunsMap(value: unknown): Record<string, BestRun> {
  if (!isRecord(value)) return {};
  const result: Record<string, BestRun> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (!key) continue;
    const clean = sanitizeBestRun(entry);
    if (clean) result[key] = clean;
  }
  return result;
}

export function cloneBestRun(run: BestRun): BestRun {
  return {
    ...run,
    counts: { ...run.counts },
  };
}

/** PT-BR status badge copy tailored to ExperienceMode (Adult/Pro vs. Kids). */
export function bestRunStatusCopy(
  status: BestRunStatus,
  experienceMode: ExperienceMode,
): { label: string; tone: "record" | "neutral" | "encourage" } {
  if (experienceMode === "kids") {
    switch (status) {
      case "first":
        return { label: "Primeira jogada!", tone: "record" };
      case "new-record":
        return { label: "Você passou sua marca!", tone: "record" };
      case "tied":
        return { label: "Empatou com seu recorde!", tone: "neutral" };
      case "partial":
        return { label: "Treino de trecho", tone: "neutral" };
      case "kept-best":
        return { label: "Quase lá! Tente bater sua marca!", tone: "encourage" };
    }
  }

  switch (status) {
    case "first":
      return { label: "Primeira jogada! Recorde inicial", tone: "record" };
    case "new-record":
      return { label: "Novo recorde!", tone: "record" };
    case "tied":
      return { label: "Empatou com seu recorde!", tone: "neutral" };
    case "partial":
      return { label: "Trecho parcial (recorde mantido)", tone: "neutral" };
    case "kept-best":
      return { label: "Melhor marca mantida", tone: "encourage" };
  }
}

export function formatSignedDelta(value: number, suffix = ""): string {
  const rounded = Math.round(value);
  if (rounded > 0) return `+${rounded}${suffix}`;
  if (rounded < 0) return `${rounded}${suffix}`;
  return `0${suffix}`;
}

function clampInt(value: unknown, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
