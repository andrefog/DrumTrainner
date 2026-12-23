import type { Hand } from "../types/score";
import type { LaneId, NoteFlags } from "../song/types";
import type { PatternCell, PatternLayer } from "./types";

export function cell(
  quarter: number,
  lane: LaneId,
  extras: {
    hand?: Hand;
    velocity?: number;
    flags?: NoteFlags;
    graceHand?: Hand;
  } = {},
): PatternCell {
  const next: PatternCell = { quarter, lane };
  if (extras.hand) next.hand = extras.hand;
  if (extras.velocity != null) next.velocity = extras.velocity;
  if (extras.flags) next.flags = extras.flags;
  if (extras.graceHand) next.graceHand = extras.graceHand;
  return next;
}

export function layer(cells: readonly PatternCell[], onlyBars?: readonly number[]): PatternLayer {
  return onlyBars ? { cells, onlyBars } : { cells };
}

export function steps(
  lane: LaneId,
  step: number,
  span: number,
  extras: {
    hand?: Hand | ((index: number) => Hand);
    velocity?: number | ((index: number, quarter: number) => number);
    flags?: NoteFlags | ((index: number, quarter: number) => NoteFlags | undefined);
  } = {},
): PatternCell[] {
  const cells: PatternCell[] = [];
  let index = 0;
  for (let quarter = 0; quarter < span - 1e-6; quarter += step) {
    const hand = typeof extras.hand === "function" ? extras.hand(index) : extras.hand;
    const velocity = typeof extras.velocity === "function" ? extras.velocity(index, quarter) : extras.velocity;
    const flags = typeof extras.flags === "function" ? extras.flags(index, quarter) : extras.flags;
    cells.push(cell(roundQuarter(quarter), lane, { hand, velocity, flags }));
    index += 1;
  }
  return cells;
}

export function altHands(index: number): Hand {
  return index % 2 === 0 ? "R" : "L";
}

export function hatEighths(span = 4, hand: Hand = "R"): PatternCell[] {
  return steps("hihat", 0.5, span, {
    hand,
    velocity: (_i, quarter) => (Number.isInteger(quarter) ? 90 : 70),
  });
}

export function hatSixteenths(span = 4, twoHands = true): PatternCell[] {
  return steps("hihat", 0.25, span, {
    hand: twoHands ? altHands : "R",
    velocity: (i) => (i % 4 === 0 ? 94 : 62),
  });
}

export function rideEighths(span = 4, hand: Hand = "R"): PatternCell[] {
  return steps("ride", 0.5, span, {
    hand,
    velocity: (_i, quarter) => (Number.isInteger(quarter) ? 92 : 72),
  });
}

export function swingRide(beats: number, hand: Hand = "R"): PatternCell[] {
  return swingCymbal("ride", beats, hand, 90, 74);
}

/** Half-time shuffle hats: first and third partial of each eighth-note triplet. */
export function swingHat(beats: number, hand: Hand = "R"): PatternCell[] {
  return swingCymbal("hihat", beats, hand, 88, 70);
}

/** 16th-note triplet offsets inside one quarter-note beat. */
export function sixteenthTripletOffsets(): number[] {
  return [0, 1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6].map(roundQuarter);
}

function swingCymbal(
  lane: "ride" | "hihat",
  beats: number,
  hand: Hand,
  downbeatVelocity: number,
  skipVelocity: number,
): PatternCell[] {
  const cells: PatternCell[] = [];
  for (let beat = 0; beat < beats; beat += 1) {
    cells.push(cell(beat, lane, { hand, velocity: downbeatVelocity }));
    cells.push(cell(roundQuarter(beat + 2 / 3), lane, { hand, velocity: skipVelocity }));
  }
  return cells;
}

export function rockBackbeat(span = 4): PatternCell[] {
  const cells: PatternCell[] = [];
  for (let beat = 0; beat < span; beat += 1) {
    if (beat % 2 === 0) cells.push(cell(beat, "kick", { velocity: 110 }));
    else cells.push(cell(beat, "snare", { hand: "L", velocity: 114 }));
  }
  return cells;
}

function roundQuarter(value: number): number {
  return Math.round(value * 1000) / 1000;
}
