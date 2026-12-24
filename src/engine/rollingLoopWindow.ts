import type { Judgment, PieceId } from "../types/score";
import type { WaitStep } from "./waitMode";

export type PieceJudgmentEntry = {
  readonly judgment: Judgment;
  readonly deltaMs: number;
};

/** Materialized or projected step instance for a specific loop cycle (`${step.id}_cycle_${cycle}`). */
export type RollingVisibleStep = {
  readonly instanceId: string;
  readonly cycle: number;
  readonly step: WaitStep;
  /** Unrolled continuous beat (`cycle * passageTotalBeats + step.absBeat`). */
  readonly absBeat: number;
  /** Unrolled continuous time in seconds (`absBeat * (60 / bpm)`). */
  readonly absTimeSec: number;
  readonly judged: boolean;
  readonly judgment: Judgment | null;
  readonly waited: boolean;
  readonly partialPieces: ReadonlySet<PieceId>;
  readonly pieceJudgments: ReadonlyMap<PieceId, PieceJudgmentEntry>;
};

export type RollingTimelineMarker = {
  readonly kind: "cycle-boundary" | "bar" | "beat";
  readonly cycle: number;
  readonly absBeat: number;
  readonly absTimeSec: number;
  /** 1-based bar number in the original score (restarts cleanly at each loop cycle). */
  readonly barNumber: number | null;
};

export type RollingWindowResult = {
  readonly continuousBeat: number;
  readonly continuousTimeSec: number;
  readonly minCycle: number;
  readonly maxCycle: number;
  readonly steps: readonly RollingVisibleStep[];
  readonly markers: readonly RollingTimelineMarker[];
};

export type MaterializedStepView = {
  readonly instanceId: string;
  readonly cycle: number;
  readonly step: WaitStep;
  readonly absBeat: number;
  readonly judged: boolean;
  readonly judgment: Judgment | null;
  readonly waited: boolean;
  readonly partialHits: ReadonlyMap<PieceId, { timeSec: number; deltaMs: number }>;
  readonly pieceJudgments: ReadonlyMap<PieceId, PieceJudgmentEntry>;
};

const EMPTY_PIECES: ReadonlySet<PieceId> = new Set();
const EMPTY_PIECE_JUDGMENTS: ReadonlyMap<PieceId, PieceJudgmentEntry> = new Map();
const EPS = 1e-6;

/**
 * Pure continuous rolling-loop window generator.
 *
 * Emits all visible step instances and bar/beat/cycle-boundary markers within
 * `[continuousTimeSec - pastSec, continuousTimeSec + lookaheadSec]` across as many
 * consecutive loop cycles (`cycle - 1`, `cycle`, `cycle + 1`, `cycle + 2`, ...) as needed
 * to fill the canvas with zero gaps, jumps, or teleports.
 *
 * Uses materialized instances whenever available (preserving per-cycle `instanceId` judgments
 * as freshly played notes glide past the Hit Line to the left), while cleanly projecting
 * upcoming preview cycles ahead without inflating engine judging memory.
 */
export function collectRollingLoopWindow(input: {
  allSteps: readonly WaitStep[];
  instancesByCycle: ReadonlyMap<number, readonly MaterializedStepView[]>;
  passageTotalBeats: number;
  /** Optional cycle stride (>= passageTotalBeats) when Call-and-Response inserts pause beats between turns. */
  cycleStrideBeats?: number;
  beatsPerBar: number;
  sourceStartBar: number;
  bpm: number;
  continuousBeat: number;
  lookaheadSec: number;
  pastSec: number;
}): RollingWindowResult {
  const safeBpm = Number.isFinite(input.bpm) && input.bpm > 0 ? input.bpm : 120;
  const secPerBeat = 60 / safeBpm;
  const beatsPerSec = safeBpm / 60;
  const totalBeats = Math.max(1, input.passageTotalBeats);
  const cycleStride = Math.max(totalBeats, input.cycleStrideBeats ?? totalBeats);
  const beatsPerBar = Math.max(1, input.beatsPerBar);
  const barCount = Math.max(1, Math.round(totalBeats / beatsPerBar));

  const continuousBeat = Number.isFinite(input.continuousBeat) ? input.continuousBeat : 0;
  const continuousTimeSec = continuousBeat * secPerBeat;

  const pastBeats = Math.max(0, input.pastSec) * beatsPerSec;
  const futureBeats = Math.max(0, input.lookaheadSec) * beatsPerSec;
  const minBeat = continuousBeat - pastBeats;
  const maxBeat = continuousBeat + futureBeats;

  const minCycle = Math.max(0, Math.floor((minBeat - EPS) / cycleStride));
  const maxCycle = Math.max(minCycle, Math.floor((maxBeat + EPS) / cycleStride));

  const steps: RollingVisibleStep[] = [];
  const markers: RollingTimelineMarker[] = [];

  for (let cycle = minCycle; cycle <= maxCycle; cycle++) {
    const cycleStartBeat = cycle * cycleStride;

    // Emit barlines, cycle-boundary seams, and beat markers for this cycle
    for (let localBar = 0; localBar < barCount; localBar++) {
      const barAbsBeat = cycleStartBeat + localBar * beatsPerBar;
      if (barAbsBeat >= minBeat - EPS && barAbsBeat <= maxBeat + EPS) {
        markers.push({
          kind: localBar === 0 && cycle > 0 ? "cycle-boundary" : "bar",
          cycle,
          absBeat: barAbsBeat,
          absTimeSec: barAbsBeat * secPerBeat,
          barNumber: input.sourceStartBar + localBar + 1,
        });
      }
      for (let b = 1; b < beatsPerBar; b++) {
        const beatAbs = barAbsBeat + b;
        if (beatAbs >= minBeat - EPS && beatAbs <= maxBeat + EPS) {
          markers.push({
            kind: "beat",
            cycle,
            absBeat: beatAbs,
            absTimeSec: beatAbs * secPerBeat,
            barNumber: null,
          });
        }
      }
    }

    // Emit subtle beat markers during any Call-and-Response rest pause between turns
    const pauseBeats = Math.max(0, Math.round(cycleStride - totalBeats));
    if (pauseBeats > 0) {
      const pauseStart = cycleStartBeat + totalBeats;
      if (pauseStart >= minBeat - EPS && pauseStart <= maxBeat + EPS) {
        markers.push({
          kind: "bar",
          cycle,
          absBeat: pauseStart,
          absTimeSec: pauseStart * secPerBeat,
          barNumber: null,
        });
      }
      for (let b = 1; b < pauseBeats; b++) {
        const beatAbs = pauseStart + b;
        if (beatAbs >= minBeat - EPS && beatAbs <= maxBeat + EPS) {
          markers.push({
            kind: "beat",
            cycle,
            absBeat: beatAbs,
            absTimeSec: beatAbs * secPerBeat,
            barNumber: null,
          });
        }
      }
    }

    // Emit steps for this cycle: prefer materialized instances (with live per-cycle judgments)
    const materialized = input.instancesByCycle.get(cycle);
    if (materialized) {
      for (const inst of materialized) {
        if (inst.absBeat < minBeat - EPS || inst.absBeat > maxBeat + EPS) continue;
        steps.push({
          instanceId: inst.instanceId,
          cycle: inst.cycle,
          step: inst.step,
          absBeat: inst.absBeat,
          absTimeSec: inst.absBeat * secPerBeat,
          judged: inst.judged,
          judgment: inst.judgment,
          waited: inst.waited,
          partialPieces: inst.partialHits.size > 0 ? new Set(inst.partialHits.keys()) : EMPTY_PIECES,
          pieceJudgments: inst.pieceJudgments.size > 0 ? inst.pieceJudgments : EMPTY_PIECE_JUDGMENTS,
        });
      }
    } else {
      for (const step of input.allSteps) {
        const absBeat = cycleStartBeat + step.absBeat;
        if (absBeat < minBeat - EPS || absBeat > maxBeat + EPS) continue;
        steps.push({
          instanceId: `${step.id}_cycle_${cycle}`,
          cycle,
          step,
          absBeat,
          absTimeSec: absBeat * secPerBeat,
          judged: false,
          judgment: null,
          waited: false,
          partialPieces: EMPTY_PIECES,
          pieceJudgments: EMPTY_PIECE_JUDGMENTS,
        });
      }
    }
  }

  return {
    continuousBeat,
    continuousTimeSec,
    minCycle,
    maxCycle,
    steps,
    markers,
  };
}
