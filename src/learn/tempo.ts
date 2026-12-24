import { COPY } from "./copy";
import type { Lesson } from "./types";

export const DEFAULT_SUCCESSES_TO_RAISE = 2;
export const DEFAULT_MISSES_TO_LOWER = 2;

export type TempoMove = "raised" | "lowered" | "held" | "arrived" | "floor";

export type TempoState = {
  bpm: number;
  min: number;
  target: number;
  step: number;
  successesToRaise: number;
  missesToLower: number;
  successRun: number;
  missRun: number;
};

export type TempoDecision = {
  state: TempoState;
  move: TempoMove;
  message: string;
};

export type TempoOptions = {
  step?: number;
  successesToRaise?: number;
  missesToLower?: number;
};

export function startTempo(lesson: Pick<Lesson, "bpmMin" | "bpmTarget">, options: TempoOptions = {}): TempoState {
  const min = Math.round(lesson.bpmMin);
  const target = Math.max(min, Math.round(lesson.bpmTarget));
  const span = target - min;
  const suggested = span === 0 ? 0 : span <= 8 ? Math.max(1, Math.round(span / 2)) : 4;
  const step = span === 0 ? 0 : Math.max(1, options.step ?? suggested);
  return {
    bpm: min,
    min,
    target,
    step,
    successesToRaise: Math.max(1, options.successesToRaise ?? DEFAULT_SUCCESSES_TO_RAISE),
    missesToLower: Math.max(1, options.missesToLower ?? DEFAULT_MISSES_TO_LOWER),
    successRun: 0,
    missRun: 0,
  };
}

/** After a pass or a miss, the next BPM and a short reason. Bounded by the lesson range. */
export function applyTempo(state: TempoState, passed: boolean): TempoDecision {
  if (passed) return onPass(state);
  return onMiss(state);
}

function onPass(state: TempoState): TempoDecision {
  const successRun = state.successRun + 1;
  const base = { ...state, successRun, missRun: 0 };
  if (state.bpm >= state.target) {
    return decision({ ...base, successRun: 0 }, "arrived", COPY.tempo.arrive(state.bpm));
  }
  if (successRun < state.successesToRaise) {
    return decision(base, "held", COPY.tempo.hold(state.bpm));
  }
  const bpm = Math.min(state.target, state.bpm + state.step);
  const move = bpm >= state.target ? "arrived" : "raised";
  const message = move === "arrived" ? COPY.tempo.arrive(bpm) : COPY.tempo.raise(bpm);
  return decision({ ...base, bpm, successRun: 0 }, move, message);
}

function onMiss(state: TempoState): TempoDecision {
  const missRun = state.missRun + 1;
  const base = { ...state, missRun, successRun: 0 };
  if (missRun < state.missesToLower) {
    return decision(base, "held", COPY.tempo.retry(state.bpm));
  }
  if (state.bpm <= state.min || state.step <= 0) {
    return decision({ ...base, bpm: state.min, missRun: 0 }, "floor", COPY.tempo.floor(state.min));
  }
  const bpm = Math.max(state.min, state.bpm - state.step);
  return decision({ ...base, bpm, missRun: 0 }, "lowered", COPY.tempo.lower(bpm));
}

function decision(state: TempoState, move: TempoMove, message: string): TempoDecision {
  return { state, move, message };
}
