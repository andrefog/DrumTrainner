import type { CountInStyle } from "../train/countIn";

/**
 * One listen-and-play round.
 * Call and response are separate passes: stop, empty the highway, count in, then play.
 * They never jump from the end of a phrase back onto a highway that is already full.
 */
export type RoundPhase = "ready" | "count-in-call" | "call" | "count-in-turn" | "turn" | "result";

export type RoundEvent =
  | { type: "start" }
  | { type: "downbeat" }
  | { type: "phrase-end" }
  | { type: "again" }
  | { type: "stop" };

export function roundScript(style: CountInStyle): RoundPhase[] {
  const countCall: RoundPhase[] = style === "off" ? [] : ["count-in-call"];
  const countTurn: RoundPhase[] = style === "off" ? [] : ["count-in-turn"];
  return [...countCall, "call", ...countTurn, "turn", "result"];
}

/** Total function. An illegal move leaves the phase unchanged. */
export function reduceRound(phase: RoundPhase, event: RoundEvent, style: CountInStyle): RoundPhase {
  if (event.type === "stop") return phase === "ready" ? phase : "ready";
  if (event.type === "start" && phase === "ready") return style === "off" ? "call" : "count-in-call";
  if (event.type === "downbeat" && phase === "count-in-call") return "call";
  if (event.type === "downbeat" && phase === "count-in-turn") return "turn";
  if (event.type === "phrase-end" && phase === "call") return style === "off" ? "turn" : "count-in-turn";
  if (event.type === "phrase-end" && phase === "turn") return "result";
  if (event.type === "again" && phase === "result") return style === "off" ? "call" : "count-in-call";
  return phase;
}

/** Walks a whole round, including the clean restart between call and response. */
export function playRound(style: CountInStyle): RoundPhase[] {
  const seen: RoundPhase[] = [];
  let phase: RoundPhase = "ready";
  const steps: RoundEvent[] = [
    { type: "start" },
    { type: "downbeat" },
    { type: "phrase-end" },
    { type: "downbeat" },
    { type: "phrase-end" },
  ];
  for (const event of steps) {
    const next = reduceRound(phase, event, style);
    if (next !== phase) seen.push(next);
    phase = next;
  }
  return seen;
}
