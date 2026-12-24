import { isFootPiece, type StickingOrigin } from "../notation/sticking";
import type { Hand, PieceId, Score } from "../types/score";

export type WaitPassageNote = {
  /** 0-based bar index relative to the start of the extracted passage. */
  bar: number;
  /** Beat offset inside `bar` (0 .. beatsPerBar). */
  beatInBar: number;
  /** Passage-relative absolute beat (`bar * beatsPerBar + beatInBar`). */
  absBeat: number;
  piece: PieceId;
  vel: number;
  hand?: Hand;
  graceHand?: Hand;
  stickingOrigin?: StickingOrigin;
};

export type WaitSongAudioSpan = {
  /** Excerpt start timestamp in the original audio file (seconds). */
  startSec: number;
  /** Excerpt end timestamp in the original audio file (seconds). */
  endSec: number;
  /** Native BPM of the original audio excerpt (used to scale playbackRate with Wait BPM). */
  baseBpm: number;
};

/**
 * Decoupled passage payload consumed by Wait Mode.
 * Reusable from GameScreen selections, Learn lessons, and standalone Drills.
 */
export type WaitPassage = {
  title: string;
  bpm: number;
  beatsPerBar: number;
  beatUnit: number;
  /** 0-based inclusive bar range in the original expanded score. */
  sourceStartBar: number;
  sourceEndBar: number;
  barCount: number;
  notes: readonly WaitPassageNote[];
  /** Optional audio file window when training an excerpt from a song with backing audio. */
  songAudioSpan?: WaitSongAudioSpan | null;
};

const DEDUP_BEAT_EPS = 0.01;

/** Count expanded (unrolled) bars present in a Score. */
export function totalBarsInScore(score: Pick<Score, "sections" | "notes">): number {
  let count = 1;
  for (const section of score.sections) {
    count = Math.max(count, section.startBar + section.barCount);
  }
  for (const note of score.notes) {
    count = Math.max(count, note.bar + 1);
  }
  return count;
}

/**
 * Extract an expanded, unrolled bar range `[startBar, endBar]` from a Score
 * into a standalone WaitPassage payload.
 */
export function extractWaitPassage(input: {
  title: string;
  score: Score;
  startBar: number;
  endBar: number;
  bpm?: number;
  songAudioSpan?: WaitSongAudioSpan | null;
}): WaitPassage {
  const { title, score } = input;
  const totalBars = totalBarsInScore(score);
  const rawStart = Math.min(input.startBar, input.endBar);
  const rawEnd = Math.max(input.startBar, input.endBar);
  const sourceStartBar = Math.max(0, Math.min(totalBars - 1, Math.floor(rawStart)));
  const sourceEndBar = Math.max(sourceStartBar, Math.min(totalBars - 1, Math.floor(rawEnd)));
  const barCount = sourceEndBar - sourceStartBar + 1;

  const beatsPerBar = score.timeSignature[0] > 0 ? score.timeSignature[0] : 4;
  const beatUnit = Math.max(1, Math.round(score.timeSignature[1] || 4));
  const rawBpm = input.bpm ?? score.bpm;
  const bpm = Number.isFinite(rawBpm) && rawBpm > 0 ? Math.round(rawBpm) : 120;

  const notes: WaitPassageNote[] = [];
  for (const note of score.notes) {
    if (note.bar < sourceStartBar || note.bar > sourceEndBar) continue;
    const relBar = note.bar - sourceStartBar;
    const beatInBar = Math.max(0, Math.min(beatsPerBar - 1e-4, note.t));
    const absBeat = relBar * beatsPerBar + beatInBar;
    const foot = isFootPiece(note.piece);
    notes.push({
      bar: relBar,
      beatInBar,
      absBeat,
      piece: note.piece,
      vel: note.vel || 100,
      ...(foot ? {} : { hand: note.hand, graceHand: note.graceHand, stickingOrigin: note.stickingOrigin }),
    });
  }

  notes.sort((a, b) => a.absBeat - b.absBeat || a.piece.localeCompare(b.piece));
  const deduped: WaitPassageNote[] = [];
  for (const note of notes) {
    const prev = deduped[deduped.length - 1];
    if (prev && prev.piece === note.piece && Math.abs(prev.absBeat - note.absBeat) < DEDUP_BEAT_EPS) {
      if (note.vel > prev.vel) {
        prev.vel = note.vel;
        if (note.hand) prev.hand = note.hand;
        if (note.graceHand) prev.graceHand = note.graceHand;
        if (note.stickingOrigin) prev.stickingOrigin = note.stickingOrigin;
      }
      continue;
    }
    deduped.push(note);
  }

  return {
    title: title || score.title || "Trecho",
    bpm,
    beatsPerBar,
    beatUnit,
    sourceStartBar,
    sourceEndBar,
    barCount,
    notes: deduped,
    ...(input.songAudioSpan ? { songAudioSpan: input.songAudioSpan } : {}),
  };
}

/** Human-readable 1-based PT-BR bar range label (e.g. "Comp. 13–16"). */
export function formatBarRangeLabel(passage: Pick<WaitPassage, "sourceStartBar" | "sourceEndBar">): string {
  const first = passage.sourceStartBar + 1;
  const last = passage.sourceEndBar + 1;
  return first === last ? `Comp. ${first}` : `Comp. ${first}–${last}`;
}
