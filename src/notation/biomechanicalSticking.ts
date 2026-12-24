import type { Hand, PieceId } from "../types/score";
import { isFootPiece } from "./sticking";

/**
 * Normalized 2D physical coordinates of an Alesis Nitro Pro kit (right-handed drummer perspective).
 * - x in [-1, +1]: left -> right
 * - y in [0, 1]: near -> far
 */
export type KitPoint2D = Readonly<{ x: number; y: number }>;

export const ALESIS_KIT_COORDS: Readonly<Record<string, KitPoint2D>> = {
  hihat_closed: { x: -0.85, y: 0.35 },
  hihat_open: { x: -0.85, y: 0.35 },
  crash: { x: -0.75, y: 0.9 },
  snare: { x: -0.35, y: 0.15 },
  tom_high: { x: -0.25, y: 0.65 },
  tom_mid: { x: 0.25, y: 0.65 },
  ride: { x: 0.75, y: 0.8 },
  tom_floor: { x: 0.8, y: 0.25 },
  crash_2: { x: 0.9, y: 0.9 },
};

const FALLBACK_COORD: KitPoint2D = { x: 0, y: 0.4 };

export function kitCoordForPiece(piece: PieceId | string): KitPoint2D {
  return ALESIS_KIT_COORDS[piece] ?? FALLBACK_COORD;
}

export function euclideanKitDistance(a: string, b: string): number {
  if (a === b) return 0;
  const pa = kitCoordForPiece(a);
  const pb = kitCoordForPiece(b);
  return Math.hypot(pb.x - pa.x, pb.y - pa.y);
}

export type BiomechanicalNoteInput = {
  bar: number;
  t: number;
  piece: PieceId;
  vel?: number;
  hand?: Hand;
  graceHand?: Hand;
};

export type BiomechanicalOptimizeOptions = {
  /** Tempo in BPM used to convert beats to physical milliseconds (default 120). */
  bpm?: number;
  /** Quarter-notes per bar (default 4). */
  beatsPerBar?: number;
  /** Simultaneous hit grouping window in milliseconds (default 15ms). */
  chordWindowMs?: number;
  /**
   * When true, notes that already carry an explicit `hand` keep their hand as a hard constraint
   * in the Viterbi search. When false, all hand notes are solved fresh from scratch.
   */
  preserveExplicit?: boolean;
};

type LastHandKind = "R" | "L" | "B";

type DpState = {
  posR: string;
  posL: string;
  lastHand: LastHandKind;
  streak: 1 | 2 | 3;
  timeR: number;
  timeL: number;
  cost: number;
  prevIdx: number;
  /** Hands assigned to each note index in the current slice (in slice order). */
  assignment: readonly Hand[];
};

type TimeSlice = {
  timeMs: number;
  barBeat: number;
  noteIndices: number[];
  pieces: PieceId[];
  explicitHands: (Hand | undefined)[];
};

function isHiHat(piece: string): boolean {
  return piece === "hihat_closed" || piece === "hihat_open";
}

function isRide(piece: string): boolean {
  return piece === "ride";
}

function isLeadCymbal(piece: string): boolean {
  return isHiHat(piece) || isRide(piece);
}

function isCrash(piece: string): boolean {
  return piece === "crash" || piece === "crash_2";
}

/** Standard right-handed rock posture: Right hand on hi-hat (-0.85), Left hand on snare (-0.35). */
function isStandardHatSnareCross(posR: string, posL: string): boolean {
  return isHiHat(posR) && posL === "snare";
}

/**
 * Computes physical arm-crossing penalty between current R and L positions.
 * Tolerates small vertical alignments (|dx| <= 0.12, e.g. snare <-> tom_high)
 * and permits the standard right-handed R=hihat / L=snare cross at zero penalty.
 */
function armCrossingCost(posR: string, posL: string, simultaneous: boolean, dtMs: number): number {
  if (isStandardHatSnareCross(posR, posL)) return 0;

  const r = kitCoordForPiece(posR);
  const l = kitCoordForPiece(posL);
  const cross = l.x - r.x;

  // Classic open or right-side-dominant stance: L is left of (or aligned with) R.
  if (cross <= 0.12) return 0;

  // Unnatural crossing: L is significantly to the right of R (e.g. L on floor tom/ride while R is on snare/tom1/hat)
  if (simultaneous) {
    return 20 + 26 * cross;
  }

  // Consecutive transition: crossing matters strongly when both arms are actively moving close in time
  if (dtMs < 320) {
    const urgency = (320 - dtMs) / 320;
    return (11 + 18 * cross) * urgency;
  }

  return 1.5 * cross;
}

/**
 * Physical travel cost for moving a single arm from `fromPiece` to `toPiece` in `dtArmMs`.
 */
function armTravelCost(fromPiece: string, toPiece: string, dtArmMs: number): number {
  const dist = euclideanKitDistance(fromPiece, toPiece);
  if (dist < 0.001) return 0;

  const dtSec = Math.max(0.045, dtArmMs / 1000);
  const velocity = dist / dtSec;

  // Gentle distance effort even when slow; steep quadratic penalty when velocity exceeds comfortable human speed
  let cost = 0.85 * dist;
  if (velocity > 2.2) {
    const excess = velocity - 2.2;
    cost += 0.32 * excess * excess * (0.5 + dist);
  }
  return cost;
}

/** Natural zone & lead-hand ergonomic bias for a single hand hitting a piece. */
function singleHandErgonomics(piece: string, hand: Hand, isStrongBeat: boolean, afterRest: boolean): number {
  let cost = 0;

  if (isHiHat(piece)) {
    // Right hand naturally leads on hi-hat; left hand is okay for fast alternating 16th patterns
    cost += hand === "R" ? -0.45 : 0.75;
  } else if (isRide(piece)) {
    // Ride sits far right (+0.75): right hand is strongly preferred; reaching L across the kit to ride is awkward
    cost += hand === "R" ? -0.9 : 8.5;
  } else if (piece === "tom_floor") {
    // Floor tom sits far right (+0.80): right hand is strongly preferred, left only for rapid alternating floor-tom runs
    cost += hand === "R" ? -0.45 : 3.0;
  } else if (piece === "tom_mid") {
    cost += hand === "R" ? -0.15 : 0.4;
  } else if (piece === "crash") {
    // Left crash is naturally struck by R on strong downbeats unless R is far away on the right
    if (isStrongBeat) cost += hand === "R" ? -0.95 : 0.35;
    else cost += hand === "R" ? -0.3 : 0.15;
  } else if (piece === "crash_2") {
    cost += hand === "R" ? -0.8 : 4.2;
  } else if (piece === "snare") {
    // Slight R preference at phrase start, neutral otherwise
    if (afterRest && isStrongBeat) cost += hand === "R" ? -0.35 : 0.1;
  } else if (piece === "tom_high") {
    if (afterRest && isStrongBeat) cost += hand === "R" ? -0.25 : 0.05;
  }

  return cost;
}

/** Fatigue & repetition cost when the same hand strikes consecutively. */
function sameHandRepetitionCost(
  piece: string,
  prevPiece: string,
  hand: Hand,
  dtSliceMs: number,
  nextStreak: 1 | 2 | 3,
): number {
  if (nextStreak <= 1) return 0;

  // Steady right-hand cymbal riding (8ths / quarters, >= 190ms) is the backbone of drumming
  if (hand === "R" && isLeadCymbal(piece) && isLeadCymbal(prevPiece) && dtSliceMs >= 190) {
    return 0.1;
  }

  // Fast consecutive hits with the same hand (< 190ms, e.g. 16ths at 120 BPM = 125ms)
  if (dtSliceMs < 190) {
    const speedFactor = (190 - dtSliceMs) / 190;
    const crossPieceJump = prevPiece !== piece ? 2.4 * euclideanKitDistance(prevPiece, piece) : 0;
    if (nextStreak === 2) {
      // Moderate double-stroke cost: alternating R L R L wins on straight runs,
      // but a tactical double (R R / L L) beats an ugly arm cross or huge jump!
      return 2.6 + 3.4 * speedFactor + crossPieceJump;
    }
    // 3+ rapid consecutive hits with the same hand -> severe fatigue penalty
    return 15.0 + 14.0 * speedFactor + crossPieceJump * 1.5;
  }

  // Medium speed (190..360ms): encourage smooth alternation on snare/toms
  if (dtSliceMs < 360) {
    const gentle = (360 - dtSliceMs) / 170;
    return (nextStreak >= 3 ? 3.2 : 1.15) * gentle;
  }

  return 0.15;
}

/**
 * Global Viterbi Dynamic Programming biomechanical sticking optimizer.
 *
 * Evaluates the entire sequence of hand drum/cymbal hits jointly—weighing physical arm travel
 * velocity, arm crossing/locking on the Alesis Nitro Pro layout, same-hand repetition fatigue,
 * and ergonomic lead-hand preferences—to return the globally optimal `R`/`L` assignment.
 *
 * - Pure & deterministic: never mutates input notes.
 * - Foot pieces (`kick`, `hihat_pedal`) ALWAYS keep `hand = undefined`.
 */
export function optimizeBiomechanicalSticking<T extends BiomechanicalNoteInput>(
  notes: readonly T[],
  options: BiomechanicalOptimizeOptions = {},
): Array<T & { hand?: Hand }> {
  if (notes.length === 0) return [];

  const bpm = Math.max(30, Math.min(300, options.bpm ?? 120));
  const beatsPerBar = Math.max(1, options.beatsPerBar ?? 4);
  const chordWindowMs = Math.max(1, options.chordWindowMs ?? 15);
  const preserveExplicit = options.preserveExplicit ?? false;
  const msPerBeat = 60000 / bpm;

  // Index and sort hand notes chronologically (keeping original indices so output order is untouched)
  const handRefs: Array<{ idx: number; timeMs: number; barBeat: number; piece: PieceId; vel: number; hand?: Hand }> = [];
  for (let i = 0; i < notes.length; i++) {
    const n = notes[i];
    if (isFootPiece(n.piece)) continue;
    const totalBeats = n.bar * beatsPerBar + n.t;
    handRefs.push({
      idx: i,
      timeMs: totalBeats * msPerBeat,
      barBeat: n.t,
      piece: n.piece,
      vel: n.vel ?? 100,
      hand: preserveExplicit ? n.hand : undefined,
    });
  }

  const out: Array<T & { hand?: Hand }> = notes.map((n) =>
    isFootPiece(n.piece) ? { ...n, hand: undefined } : { ...n },
  );

  if (handRefs.length === 0) return out;

  handRefs.sort((a, b) => a.timeMs - b.timeMs || a.idx - b.idx);

  // Group simultaneous hand hits within chordWindowMs into time slices
  const slices: TimeSlice[] = [];
  for (const ref of handRefs) {
    const prev = slices[slices.length - 1];
    if (prev && Math.abs(ref.timeMs - prev.timeMs) <= chordWindowMs) {
      prev.noteIndices.push(ref.idx);
      prev.pieces.push(ref.piece);
      prev.explicitHands.push(ref.hand);
    } else {
      slices.push({
        timeMs: ref.timeMs,
        barBeat: ref.barBeat,
        noteIndices: [ref.idx],
        pieces: [ref.piece],
        explicitHands: [ref.hand],
      });
    }
  }

  // Initial rest state: R hovering over hihat_closed, L hovering over snare (classic kit posture)
  const layers: DpState[][] = [];
  const initState: DpState = {
    posR: "hihat_closed",
    posL: "snare",
    lastHand: "B",
    streak: 1,
    timeR: -10_000,
    timeL: -10_000,
    cost: 0,
    prevIdx: -1,
    assignment: [],
  };

  let prevLayer: DpState[] = [initState];

  for (let sIdx = 0; sIdx < slices.length; sIdx++) {
    const slice = slices[sIdx];
    const dtSliceMs = sIdx === 0 ? 10_000 : Math.max(15, slice.timeMs - slices[sIdx - 1].timeMs);
    const isStrongBeat = Math.abs(slice.barBeat - Math.round(slice.barBeat)) < 0.06 && Math.round(slice.barBeat) % 2 === 0;
    const afterRest = dtSliceMs >= 420;

    // Candidate hand assignments for this slice
    const candidates: Array<{
      hands: Hand[];
      pieceR: string | null;
      pieceL: string | null;
      activeHand: LastHandKind;
    }> = [];

    if (slice.pieces.length === 1) {
      const piece = slice.pieces[0];
      const locked = slice.explicitHands[0];
      if (!locked || locked === "R") {
        candidates.push({ hands: ["R"], pieceR: piece, pieceL: null, activeHand: "R" });
      }
      if (!locked || locked === "L") {
        candidates.push({ hands: ["L"], pieceR: null, pieceL: piece, activeHand: "L" });
      }
    } else {
      // 2+ simultaneous hand notes: optimize primary pair (0, 1); any extra note inherits nearest hand
      const p0 = slice.pieces[0];
      const p1 = slice.pieces[1];
      const e0 = slice.explicitHands[0];
      const e1 = slice.explicitHands[1];

      const tryPair = (h0: Hand, h1: Hand) => {
        if (e0 && e0 !== h0) return;
        if (e1 && e1 !== h1) return;
        const hands: Hand[] = [h0, h1];
        for (let k = 2; k < slice.pieces.length; k++) {
          const ek = slice.explicitHands[k];
          if (ek) {
            hands.push(ek);
          } else {
            const pk = slice.pieces[k];
            const pieceR = h0 === "R" ? p0 : p1;
            const pieceL = h0 === "L" ? p0 : p1;
            hands.push(euclideanKitDistance(pk, pieceR) <= euclideanKitDistance(pk, pieceL) ? "R" : "L");
          }
        }
        candidates.push({
          hands,
          pieceR: h0 === "R" ? p0 : p1,
          pieceL: h0 === "L" ? p0 : p1,
          activeHand: "B",
        });
      };

      tryPair("R", "L");
      tryPair("L", "R");
      // Fallback if explicit constraints forced identical hands on a chord
      if (candidates.length === 0) {
        const hands = slice.pieces.map((_, k) => slice.explicitHands[k] ?? (k % 2 === 0 ? "R" : "L"));
        const idxR = hands.indexOf("R");
        const idxL = hands.indexOf("L");
        candidates.push({
          hands,
          pieceR: idxR >= 0 ? slice.pieces[idxR] : null,
          pieceL: idxL >= 0 ? slice.pieces[idxL] : null,
          activeHand: idxR >= 0 && idxL >= 0 ? "B" : idxR >= 0 ? "R" : "L",
        });
      }
    }

    // Deduplicate best path into each discrete state key (posR|posL|lastHand|streak)
    const bestByKey = new Map<string, DpState>();

    for (let pIdx = 0; pIdx < prevLayer.length; pIdx++) {
      const prev = prevLayer[pIdx];

      for (const cand of candidates) {
        const nextPosR = cand.pieceR ?? prev.posR;
        const nextPosL = cand.pieceL ?? prev.posL;
        const nextTimeR = cand.pieceR ? slice.timeMs : prev.timeR;
        const nextTimeL = cand.pieceL ? slice.timeMs : prev.timeL;

        let nextStreak: 1 | 2 | 3 = 1;
        if (cand.activeHand !== "B") {
          if (prev.lastHand === cand.activeHand) {
            // Only accumulate rapid-fatigue streak when consecutive strikes are genuinely fast (< 220ms)
            nextStreak = dtSliceMs >= 220 ? 1 : prev.streak >= 3 ? 3 : ((prev.streak + 1) as 2 | 3);
          } else if (prev.lastHand === "B" && dtSliceMs < 190) {
            nextStreak = 2;
          }
        }

        let stepCost = 0;

        if (cand.activeHand === "B" && cand.pieceR && cand.pieceL) {
          // Both hands play simultaneously
          stepCost += armTravelCost(prev.posR, cand.pieceR, slice.timeMs - prev.timeR);
          stepCost += armTravelCost(prev.posL, cand.pieceL, slice.timeMs - prev.timeL);
          stepCost += armCrossingCost(cand.pieceR, cand.pieceL, true, dtSliceMs);
          stepCost += singleHandErgonomics(cand.pieceR, "R", isStrongBeat, afterRest);
          stepCost += singleHandErgonomics(cand.pieceL, "L", isStrongBeat, afterRest);
          if (isStandardHatSnareCross(cand.pieceR, cand.pieceL)) {
            stepCost -= 1.4; // Classic crossed rock groove anchor
          } else if (isCrash(cand.pieceR) && cand.pieceL === "snare") {
            stepCost -= 0.9;
          } else if (isRide(cand.pieceR) && cand.pieceL === "snare") {
            stepCost -= 1.2;
          }
          // Penalize immediate consecutive same-piece double-hand spam unless steady groove
          if (prev.lastHand === "B" && dtSliceMs < 150) {
            stepCost += 1.5;
          }
        } else if (cand.activeHand === "R" && cand.pieceR) {
          stepCost += armTravelCost(prev.posR, cand.pieceR, slice.timeMs - prev.timeR);
          stepCost += armCrossingCost(nextPosR, nextPosL, false, dtSliceMs);
          stepCost += singleHandErgonomics(cand.pieceR, "R", isStrongBeat, afterRest);
          stepCost += sameHandRepetitionCost(cand.pieceR, prev.posR, "R", dtSliceMs, nextStreak);
        } else if (cand.activeHand === "L" && cand.pieceL) {
          stepCost += armTravelCost(prev.posL, cand.pieceL, slice.timeMs - prev.timeL);
          stepCost += armCrossingCost(nextPosR, nextPosL, false, dtSliceMs);
          stepCost += singleHandErgonomics(cand.pieceL, "L", isStrongBeat, afterRest);
          stepCost += sameHandRepetitionCost(cand.pieceL, prev.posL, "L", dtSliceMs, nextStreak);
        }

        const totalCost = prev.cost + stepCost;
        const key = `${nextPosR}|${nextPosL}|${cand.activeHand}|${nextStreak}`;
        const existing = bestByKey.get(key);
        if (!existing || totalCost < existing.cost) {
          bestByKey.set(key, {
            posR: nextPosR,
            posL: nextPosL,
            lastHand: cand.activeHand,
            streak: nextStreak,
            timeR: nextTimeR,
            timeL: nextTimeL,
            cost: totalCost,
            prevIdx: pIdx,
            assignment: cand.hands,
          });
        }
      }
    }

    const nextLayer = [...bestByKey.values()];
    layers.push(nextLayer);
    prevLayer = nextLayer;
  }

  // Backtrack globally optimal path from the minimum-cost final state
  const lastLayer = layers[layers.length - 1];
  let bestIdx = 0;
  for (let i = 1; i < lastLayer.length; i++) {
    if (lastLayer[i].cost < lastLayer[bestIdx].cost) bestIdx = i;
  }

  let cursor = bestIdx;
  for (let sIdx = slices.length - 1; sIdx >= 0; sIdx--) {
    const state = layers[sIdx][cursor];
    const slice = slices[sIdx];
    for (let k = 0; k < slice.noteIndices.length; k++) {
      const noteIdx = slice.noteIndices[k];
      out[noteIdx] = { ...out[noteIdx], hand: state.assignment[k] };
    }
    cursor = state.prevIdx;
  }

  return out;
}
