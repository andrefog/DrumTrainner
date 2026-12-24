import type { SessionSummary } from "../judge/scoring";
import { lessonScore } from "./chart";
import { COPY } from "./copy";
import type { PhrasePlayback } from "./playback";
import { rateAttempt, type AttemptReview } from "./stars";
import type { GoalCriteria, Lesson } from "./types";

export type CallPhase = "idle" | "ouvir" | "sua-vez" | "resultado";

export type CallState = {
  phase: CallPhase;
  round: number;
  bpm: number;
  result: AttemptReview | null;
};

export type CallSnapshot = CallState & { prompt: string };

export type CallEvent =
  | { type: "start"; bpm: number }
  | { type: "guide-done" }
  | { type: "turn-done"; summary: SessionSummary; goal: GoalCriteria }
  | { type: "again" }
  | { type: "stop" };

export function idleCall(bpm: number): CallState {
  return { phase: "idle", round: 0, bpm: Math.round(bpm), result: null };
}

export function callPrompt(phase: CallPhase): string {
  if (phase === "ouvir") return COPY.call.listen;
  if (phase === "sua-vez") return COPY.call.yourTurn;
  if (phase === "resultado") return COPY.call.result;
  return COPY.call.idle;
}

/** Total function: unknown events leave the state untouched. */
export function callStep(state: CallState, event: CallEvent): CallState {
  if (event.type === "stop") {
    if (state.phase === "idle") return state;
    return { ...state, phase: "idle", result: null };
  }
  if (event.type === "start" && state.phase === "idle") {
    return { phase: "ouvir", round: 1, bpm: Math.round(event.bpm), result: null };
  }
  if (event.type === "guide-done" && state.phase === "ouvir") {
    return { ...state, phase: "sua-vez" };
  }
  if (event.type === "turn-done" && state.phase === "sua-vez") {
    return { ...state, phase: "resultado", result: rateAttempt(event.summary, event.goal) };
  }
  if (event.type === "again" && state.phase === "resultado") {
    return { ...state, phase: "ouvir", round: state.round + 1, result: null };
  }
  return state;
}

/**
 * Drives ouvir → sua vez → resultado, then loops when the UI asks for another round.
 * Playback is injected so this file never imports GameEngine.
 */
export class CallResponse {
  private state: CallState;
  private token = 0;

  constructor(
    private readonly playback: PhrasePlayback,
    private readonly lesson: Lesson,
    bpm?: number,
  ) {
    this.state = idleCall(bpm ?? lesson.bpmMin);
  }

  get snapshot(): CallSnapshot {
    return { ...this.state, prompt: callPrompt(this.state.phase) };
  }

  setBpm(bpm: number) {
    if (!Number.isFinite(bpm) || bpm <= 0) return;
    this.state = { ...this.state, bpm: Math.round(bpm) };
  }

  stop() {
    this.token += 1;
    this.playback.stop();
    this.state = callStep(this.state, { type: "stop" });
  }

  /** One listen-and-play cycle. From resultado, this starts the next round. */
  async playRound(): Promise<CallSnapshot> {
    const opening = this.state.phase === "idle"
      ? ({ type: "start", bpm: this.state.bpm } as const)
      : this.state.phase === "resultado"
        ? ({ type: "again" } as const)
        : null;
    if (!opening) return this.snapshot;
    const token = ++this.token;
    this.state = callStep(this.state, opening);
    const score = lessonScore(this.lesson, this.state.bpm);
    await this.playback.playGuide(score, this.state.bpm);
    if (token !== this.token) return this.snapshot;
    this.state = callStep(this.state, { type: "guide-done" });
    const summary = await this.playback.playTurn(score, this.state.bpm);
    if (token !== this.token) return this.snapshot;
    this.state = callStep(this.state, { type: "turn-done", summary, goal: this.lesson.goal });
    return this.snapshot;
  }
}
