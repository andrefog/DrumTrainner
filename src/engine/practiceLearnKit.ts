import {
  applyTempo,
  startTempo,
  type TempoDecision,
  type TempoState,
} from "../learn/tempo";
import { clampWaitBpm } from "./waitMode";

/**
 * Tempo progression & roadmap-gating configuration for the unified Practice/Learn screen.
 * Shared across Learn Roadmap lessons, Drills, and selected song passages.
 */
export type PracticeTempoGoal = {
  /** Lowest comfortable practice BPM when Adaptive Tempo steps down. */
  minBpm: number;
  /** Target BPM (lesson target or original song/drill BPM). */
  targetBpm: number;
  /**
   * When true (Learn Roadmap lessons), completing a challenge below `targetBpm`
   * counts as practice only and does NOT unlock the next lesson.
   */
  requireTargetToAdvance?: boolean;
};

/** Resolve a valid `[minBpm, targetBpm]` range for any passage (Learn, Drill, or Song excerpt). */
export function resolvePracticeTempoGoal(
  passageBpm: number,
  explicit?: PracticeTempoGoal | null,
): PracticeTempoGoal {
  const rawTarget = explicit?.targetBpm ?? passageBpm;
  const targetBpm = clampWaitBpm(rawTarget);
  const defaultMin = clampWaitBpm(Math.round(targetBpm * 0.65));
  const rawMin = explicit?.minBpm ?? defaultMin;
  const minBpm = Math.min(targetBpm, clampWaitBpm(rawMin));
  return {
    minBpm,
    targetBpm,
    requireTargetToAdvance: Boolean(explicit?.requireTargetToAdvance),
  };
}

/**
 * Seed Adaptive Tempo (`startTempo` from `learn/tempo.ts`) when the user enables "BPM Auto".
 * If the user is already sitting at `targetBpm` and `minBpm < targetBpm`, starts at a comfortable
 * ramp-up tempo (`max(minBpm, round(targetBpm * 0.8))` or `minBpm` when close) so the climb works naturally.
 */
export function seedAdaptiveTempo(
  goal: PracticeTempoGoal,
  currentBpm: number,
): TempoState {
  const base = startTempo({ bpmMin: goal.minBpm, bpmTarget: goal.targetBpm });
  const clampedCurrent = clampWaitBpm(currentBpm);
  if (goal.minBpm >= goal.targetBpm) {
    return { ...base, bpm: goal.targetBpm };
  }
  if (clampedCurrent < goal.targetBpm) {
    return { ...base, bpm: Math.max(goal.minBpm, clampedCurrent) };
  }
  const rampStart = Math.max(goal.minBpm, Math.min(goal.targetBpm - base.step, Math.round(goal.targetBpm * 0.8)));
  return { ...base, bpm: Math.max(goal.minBpm, rampStart) };
}

/** Sync manual BPM changes while Adaptive Tempo stays enabled. */
export function syncAdaptiveTempoBpm(state: TempoState, nextBpm: number): TempoState {
  const bpm = Math.max(state.min, Math.min(state.target, clampWaitBpm(nextBpm)));
  return { ...state, bpm, successRun: 0, missRun: 0 };
}

/** Advance Adaptive Tempo after a completed played pass (`stars >= 2` counts as pass). */
export function stepAdaptiveTempo(state: TempoState, passed: boolean): TempoDecision {
  return applyTempo(state, passed);
}

/**
 * Roadmap progression gate:
 * In Learn Roadmap mode (`requireTargetToAdvance: true`), a student only advances
 * when completing the challenge at `bpm >= targetBpm`.
 */
export function canAdvanceRoadmapAtBpm(
  bpm: number,
  goal?: PracticeTempoGoal | null,
): boolean {
  if (!goal?.requireTargetToAdvance) return true;
  return Math.round(bpm) >= Math.round(goal.targetBpm);
}
