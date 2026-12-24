import type { TendencyLabel } from "../judge/scoring";
import type { StarRating } from "../learn/types";
import type { ExperienceMode } from "../theme/types";

const OFFSET_DEADZONE_MS = 12;

export type TargetLapsByMode = Readonly<Record<ExperienceMode, number>>;

export type LessonRunRecord = {
  readonly timestamp: number;
  readonly accuracyPercent: number;
  readonly jitterMs: number;
  readonly bpm: number;
  readonly stars: StarRating;
  readonly mode: ExperienceMode;
};

export type StabilityTier = "tight" | "steady" | "uneven";

export type StabilityClassification = {
  readonly tier: StabilityTier;
  readonly label: string;
};

export type TimingStabilityStats = {
  readonly sampleCount: number;
  readonly avgOffsetMs: number;
  readonly jitterMs: number;
  readonly tendency: TendencyLabel;
};

export type ConsistencyStatus = "unstarted" | "building" | "sharp" | "rusty";

export type LessonConsistencyEvaluation = {
  readonly mode: ExperienceMode;
  readonly completedRunsCount: number;
  readonly minRunsForMastery: number;
  readonly maxRecentRuns: number;
  readonly masteryAccuracyAvg: number;
  readonly masteryMaxAvgJitterMs: number | null;
  readonly consistencyAvgPercent: number;
  readonly avgJitterMs: number;
  readonly runsRemainingForMastery: number;
  readonly meetsAccuracyGoal: boolean;
  readonly meetsJitterGoal: boolean;
  readonly isSharp: boolean;
  readonly needsReview: boolean;
  readonly status: ConsistencyStatus;
  /** Compact PT-BR label for roadmap lesson cards (empty when unstarted). */
  readonly cardPillLabel: string;
};

export type ConsistencyRuleSet = {
  readonly maxRecentRuns: number;
  readonly minRunsForMastery: number;
  readonly masteryAccuracyAvg: number;
  readonly masteryMaxAvgJitterMs: number | null;
  readonly unlockMinStars: 1 | 2;
  readonly minTargetLaps: number;
  readonly maxTargetLaps: number;
};

export const CONSISTENCY_RULES: Readonly<Record<ExperienceMode, ConsistencyRuleSet>> = {
  kids: {
    maxRecentRuns: 5,
    minRunsForMastery: 3,
    masteryAccuracyAvg: 85,
    masteryMaxAvgJitterMs: null,
    unlockMinStars: 1,
    minTargetLaps: 4,
    maxTargetLaps: 8,
  },
  adult: {
    maxRecentRuns: 10,
    minRunsForMastery: 5,
    masteryAccuracyAvg: 92,
    masteryMaxAvgJitterMs: 35,
    unlockMinStars: 2,
    minTargetLaps: 12,
    maxTargetLaps: 16,
  },
} as const;

export const STABILITY_THRESHOLDS_MS = {
  tight: 22,
  steady: 38,
} as const;

export function unlockMinStarsForMode(mode: ExperienceMode): 1 | 2 {
  return CONSISTENCY_RULES[mode].unlockMinStars;
}

/**
 * Resolves the required consecutive laps for a Learn lesson according to `experienceMode`:
 * - `kids`: 4 to 8 laps (builds steady feel without fatigue)
 * - `adult`: 12 to 16 laps (real endurance & rhythmic consistency)
 */
export function resolveTargetLaps(
  lesson: { readonly bars: number; readonly targetLaps?: Partial<TargetLapsByMode> },
  mode: ExperienceMode,
): number {
  const rules = CONSISTENCY_RULES[mode];
  const explicit = lesson.targetLaps?.[mode];
  if (typeof explicit === "number" && Number.isFinite(explicit)) {
    return clampInt(explicit, rules.minTargetLaps, rules.maxTargetLaps);
  }
  if (mode === "kids") {
    return lesson.bars <= 2 ? 6 : 4;
  }
  return lesson.bars <= 2 ? 16 : 12;
}

/**
 * Computes timing stability statistics across all matched hit deltas (`perfect`, `good`, `poor`).
 * - `jitterMs`: population standard deviation (ms), 0 for identical hits, scales proportionally with spread.
 * - `avgOffsetMs`: signed mean offset (ms); negative = rushing, positive = dragging.
 */
export function computeTimingStats(hitDeltasMs: readonly number[]): TimingStabilityStats {
  let sum = 0;
  let count = 0;
  for (let i = 0; i < hitDeltasMs.length; i++) {
    const d = hitDeltasMs[i];
    if (!Number.isFinite(d)) continue;
    sum += d;
    count += 1;
  }
  if (count === 0) {
    return { sampleCount: 0, avgOffsetMs: 0, jitterMs: 0, tendency: "no tempo" };
  }

  const mean = sum / count;
  let sqDiffSum = 0;
  for (let i = 0; i < hitDeltasMs.length; i++) {
    const d = hitDeltasMs[i];
    if (!Number.isFinite(d)) continue;
    const diff = d - mean;
    sqDiffSum += diff * diff;
  }

  const sd = Math.sqrt(sqDiffSum / count);
  const jitterMs = Math.round(sd * 10) / 10;
  const avgOffsetMs = Math.round(mean);
  const tendency: TendencyLabel =
    Math.abs(avgOffsetMs) < OFFSET_DEADZONE_MS
      ? "no tempo"
      : avgOffsetMs < 0
        ? "adiantado"
        : "atrasado";
  return {
    sampleCount: count,
    avgOffsetMs,
    jitterMs,
    tendency,
  };
}

/**
 * Classifies session timing stability (`jitterMs`) into clear PT-BR labels tailored to `experienceMode`.
 */
export function classifyTimingStability(
  jitterMs: number,
  mode: ExperienceMode,
): StabilityClassification {
  const safe = Number.isFinite(jitterMs) && jitterMs >= 0 ? jitterMs : 0;
  if (safe <= STABILITY_THRESHOLDS_MS.tight) {
    return {
      tier: "tight",
      label: mode === "kids" ? "No Ritmo!" : "Relógio Suíço",
    };
  }
  if (safe <= STABILITY_THRESHOLDS_MS.steady) {
    return {
      tier: "steady",
      label: mode === "kids" ? "Mandou Bem!" : "Pulso Firme",
    };
  }
  return {
    tier: "uneven",
    label: mode === "kids" ? "Quase lá!" : "Oscilando",
  };
}

/**
 * Appends a completed session run to the rolling queue, discarding oldest runs beyond the mode limit
 * (`10` most recent for `adult`, `5` most recent for `kids`).
 */
export function appendRunHistory(
  existing: readonly LessonRunRecord[],
  next: LessonRunRecord,
  mode: ExperienceMode,
): LessonRunRecord[] {
  const limit = CONSISTENCY_RULES[mode].maxRecentRuns;
  const normalized = sanitizeRunRecord(next, mode);
  const combined = [...existing, normalized];
  if (combined.length <= limit) return combined;
  return combined.slice(combined.length - limit);
}

/**
 * Safely migrates/validates persisted `recentRuns` from `localStorage`.
 * Returns `[]` when absent or malformed so legacy profiles upgrade without data loss.
 */
export function sanitizeRecentRuns(
  raw: unknown,
  mode?: ExperienceMode,
): LessonRunRecord[] {
  if (!Array.isArray(raw)) return [];
  const limit = mode ? CONSISTENCY_RULES[mode].maxRecentRuns : CONSISTENCY_RULES.adult.maxRecentRuns;
  const cleaned: LessonRunRecord[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const parsed = parseRunRecord(item, mode ?? "adult");
    if (parsed) cleaned.push(parsed);
  }
  if (cleaned.length <= limit) return cleaned;
  return cleaned.slice(cleaned.length - limit);
}

/**
 * Evaluates multi-session consistency & mastery ("Afiado" / Platina) from rolling `recentRuns`.
 * - A single 100% run never grants Mastery on its own.
 * - `adult`: >= 5 runs, avg accuracy >= 92%, avg jitter <= 35ms.
 * - `kids`: >= 3 runs, avg accuracy >= 85%.
 * - Dropping below the mastery criteria after previously reaching "Afiado" transitions to `"rusty"`
 *   ("Enferrujou — revise!") without erasing record stars.
 */
export function evaluateLessonConsistency(
  recentRuns: readonly LessonRunRecord[],
  mode: ExperienceMode,
  previouslySharp = false,
): LessonConsistencyEvaluation {
  const rules = CONSISTENCY_RULES[mode];
  const runs =
    recentRuns.length > rules.maxRecentRuns
      ? recentRuns.slice(recentRuns.length - rules.maxRecentRuns)
      : recentRuns;
  const completedRunsCount = runs.length;

  if (completedRunsCount === 0) {
    return {
      mode,
      completedRunsCount: 0,
      minRunsForMastery: rules.minRunsForMastery,
      maxRecentRuns: rules.maxRecentRuns,
      masteryAccuracyAvg: rules.masteryAccuracyAvg,
      masteryMaxAvgJitterMs: rules.masteryMaxAvgJitterMs,
      consistencyAvgPercent: 0,
      avgJitterMs: 0,
      runsRemainingForMastery: rules.minRunsForMastery,
      meetsAccuracyGoal: false,
      meetsJitterGoal: rules.masteryMaxAvgJitterMs == null,
      isSharp: false,
      needsReview: false,
      status: "unstarted",
      cardPillLabel: "",
    };
  }

  let accSum = 0;
  let jitterSum = 0;
  for (const run of runs) {
    accSum += clampInt(run.accuracyPercent, 0, 100);
    jitterSum += Math.max(0, Number.isFinite(run.jitterMs) ? run.jitterMs : 0);
  }

  const consistencyAvgPercent = Math.round(accSum / completedRunsCount);
  const avgJitterMs = Math.round((jitterSum / completedRunsCount) * 10) / 10;
  const hasMinRuns = completedRunsCount >= rules.minRunsForMastery;
  const meetsAccuracyGoal = consistencyAvgPercent >= rules.masteryAccuracyAvg;
  const meetsJitterGoal =
    rules.masteryMaxAvgJitterMs == null ? true : avgJitterMs <= rules.masteryMaxAvgJitterMs;
  const isSharp = hasMinRuns && meetsAccuracyGoal && meetsJitterGoal;

  const wasSharpBefore = previouslySharp || wasEverSharpInPrefix(runs, rules);
  const needsReview = !isSharp && wasSharpBefore;
  const status: ConsistencyStatus = isSharp ? "sharp" : needsReview ? "rusty" : "building";
  const runsRemainingForMastery = Math.max(0, rules.minRunsForMastery - completedRunsCount);

  return {
    mode,
    completedRunsCount,
    minRunsForMastery: rules.minRunsForMastery,
    maxRecentRuns: rules.maxRecentRuns,
    masteryAccuracyAvg: rules.masteryAccuracyAvg,
    masteryMaxAvgJitterMs: rules.masteryMaxAvgJitterMs,
    consistencyAvgPercent,
    avgJitterMs,
    runsRemainingForMastery,
    meetsAccuracyGoal,
    meetsJitterGoal,
    isSharp,
    needsReview,
    status,
    cardPillLabel: formatConsistencyCardLabel({
      status,
      consistencyAvgPercent,
      completedRunsCount,
      minRunsForMastery: rules.minRunsForMastery,
      maxRecentRuns: rules.maxRecentRuns,
    }),
  };
}

export function formatConsistencyCardLabel(input: {
  readonly status: ConsistencyStatus;
  readonly consistencyAvgPercent: number;
  readonly completedRunsCount: number;
  readonly minRunsForMastery: number;
  readonly maxRecentRuns: number;
}): string {
  if (input.status === "unstarted" || input.completedRunsCount === 0) return "";
  if (input.status === "sharp") {
    return `Afiado • ${input.consistencyAvgPercent}%`;
  }
  if (input.status === "rusty") {
    return `Enferrujou — revise! (${input.consistencyAvgPercent}%)`;
  }
  const denom =
    input.completedRunsCount < input.minRunsForMastery
      ? input.minRunsForMastery
      : input.maxRecentRuns;
  return `Média ${input.consistencyAvgPercent}% • ${input.completedRunsCount}/${denom}`;
}

/**
 * Formats the consistency evolution summary line displayed at the end of a Learn session.
 */
export function formatConsistencyEvolution(
  before: LessonConsistencyEvaluation,
  after: LessonConsistencyEvaluation,
): string {
  const avgTransition =
    before.completedRunsCount > 0
      ? `${before.consistencyAvgPercent}% → ${after.consistencyAvgPercent}%`
      : `${after.consistencyAvgPercent}%`;

  if (after.isSharp) {
    return before.isSharp
      ? `Afiado mantido! Consistência: ${avgTransition} (${after.completedRunsCount} sessões)`
      : `Selo Afiado conquistado! Consistência: ${avgTransition} (${after.completedRunsCount} sessões)`;
  }

  if (after.needsReview) {
    const targetHint =
      after.masteryMaxAvgJitterMs != null
        ? `meta ≥${after.masteryAccuracyAvg}% e ≤${after.masteryMaxAvgJitterMs}ms`
        : `meta ≥${after.masteryAccuracyAvg}%`;
    return `Enferrujou — revise! Consistência: ${avgTransition} (${targetHint})`;
  }

  if (after.completedRunsCount < after.minRunsForMastery) {
    return `Consistência: ${avgTransition} (${after.completedRunsCount}/${after.minRunsForMastery} sessões para ficar Afiado)`;
  }

  if (!after.meetsAccuracyGoal) {
    return `Consistência: ${avgTransition} (alcance ${after.masteryAccuracyAvg}% de média para ficar Afiado)`;
  }

  if (after.masteryMaxAvgJitterMs != null && !after.meetsJitterGoal) {
    return `Consistência: ${avgTransition} (estabilize para ≤${after.masteryMaxAvgJitterMs}ms para ficar Afiado)`;
  }

  return `Consistência: ${avgTransition}`;
}

function wasEverSharpInPrefix(
  runs: readonly LessonRunRecord[],
  rules: ConsistencyRuleSet,
): boolean {
  if (runs.length <= rules.minRunsForMastery) return false;
  let accSum = 0;
  let jitterSum = 0;
  for (let i = 0; i < runs.length - 1; i++) {
    const run = runs[i];
    accSum += clampInt(run.accuracyPercent, 0, 100);
    jitterSum += Math.max(0, Number.isFinite(run.jitterMs) ? run.jitterMs : 0);
    const count = i + 1;
    if (count < rules.minRunsForMastery) continue;
    const avgAcc = Math.round(accSum / count);
    const avgJitter = Math.round((jitterSum / count) * 10) / 10;
    const jitterOk = rules.masteryMaxAvgJitterMs == null || avgJitter <= rules.masteryMaxAvgJitterMs;
    if (avgAcc >= rules.masteryAccuracyAvg && jitterOk) {
      return true;
    }
  }
  return false;
}

function parseRunRecord(
  item: Record<string, unknown>,
  fallbackMode: ExperienceMode,
): LessonRunRecord | null {
  const accuracy = typeof item.accuracyPercent === "number" && Number.isFinite(item.accuracyPercent)
    ? item.accuracyPercent
    : null;
  if (accuracy == null) return null;
  const mode: ExperienceMode =
    item.mode === "kids" || item.mode === "adult" ? item.mode : fallbackMode;
  return {
    timestamp:
      typeof item.timestamp === "number" && Number.isFinite(item.timestamp) && item.timestamp >= 0
        ? Math.round(item.timestamp)
        : 0,
    accuracyPercent: clampInt(accuracy, 0, 100),
    jitterMs:
      typeof item.jitterMs === "number" && Number.isFinite(item.jitterMs) && item.jitterMs >= 0
        ? Math.min(500, Math.round(item.jitterMs * 10) / 10)
        : 0,
    bpm:
      typeof item.bpm === "number" && Number.isFinite(item.bpm)
        ? clampInt(item.bpm, 20, 300)
        : 80,
    stars: clampStar(item.stars),
    mode,
  };
}

function sanitizeRunRecord(run: LessonRunRecord, fallbackMode: ExperienceMode): LessonRunRecord {
  const mode: ExperienceMode =
    run.mode === "kids" || run.mode === "adult" ? run.mode : fallbackMode;
  return {
    timestamp: Number.isFinite(run.timestamp) && run.timestamp >= 0 ? Math.round(run.timestamp) : 0,
    accuracyPercent: clampInt(run.accuracyPercent, 0, 100),
    jitterMs:
      Number.isFinite(run.jitterMs) && run.jitterMs >= 0
        ? Math.min(500, Math.round(run.jitterMs * 10) / 10)
        : 0,
    bpm: Number.isFinite(run.bpm) ? clampInt(run.bpm, 20, 300) : 80,
    stars: clampStar(run.stars),
    mode,
  };
}

function clampStar(value: unknown): StarRating {
  const stars = typeof value === "number" && Number.isFinite(value) ? value : 0;
  if (stars >= 3) return 3;
  if (stars >= 2) return 2;
  if (stars >= 1) return 1;
  return 0;
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
