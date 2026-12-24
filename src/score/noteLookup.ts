import type { Note, RuntimeNote } from "../types/score";

/** Notes grouped by score bar, in the order they appear in the chart. */
export function indexNotesByBar(notes: readonly Note[]): Map<number, Note[]> {
  const bars = new Map<number, Note[]>();
  for (const note of notes) {
    const list = bars.get(note.bar);
    if (list) list.push(note);
    else bars.set(note.bar, [note]);
  }
  return bars;
}

/** First index whose `beat` is greater than or equal to `beat`. The list must be sorted by beat. */
export function lowerBoundBeat(notes: readonly { beat: number }[], beat: number): number {
  let lo = 0;
  let hi = notes.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (notes[mid].beat < beat) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * Closest unhit note of `pieceId` inside the window.
 * Equal distances keep the note that was spawned first (smaller id), matching a forward scan.
 * `sorted` must be ordered by beat, then id.
 */
export function closestUnhit(
  sorted: readonly RuntimeNote[],
  pieceId: string,
  aroundBeat: number,
  windowBeats: number,
): RuntimeNote | null {
  if (!sorted.length || !(windowBeats >= 0)) return null;
  const start = lowerBoundBeat(sorted, aroundBeat - windowBeats);
  let best: RuntimeNote | null = null;
  let bestAbs = Infinity;
  for (let i = start; i < sorted.length; i++) {
    const note = sorted[i];
    if (note.beat - aroundBeat > windowBeats) break;
    if (note.hit || note.missed || note.ignored || note.piece !== pieceId) continue;
    const abs = Math.abs(note.beat - aroundBeat);
    if (abs <= windowBeats && (best == null || abs < bestAbs || (abs === bestAbs && note.id < best.id))) {
      best = note;
      bestAbs = abs;
    }
  }
  return best;
}

/**
 * Closest unhit note matching `filter` inside the window (any piece).
 * On equal beat distance, prefers `preferredPiece`, then smaller id.
 * `sorted` must be ordered by beat, then id.
 */
export function closestUnhitAny(
  sorted: readonly RuntimeNote[],
  aroundBeat: number,
  windowBeats: number,
  filter: (note: RuntimeNote) => boolean,
  preferredPiece?: string,
): RuntimeNote | null {
  if (!sorted.length || !(windowBeats >= 0)) return null;
  const start = lowerBoundBeat(sorted, aroundBeat - windowBeats);
  let best: RuntimeNote | null = null;
  let bestAbs = Infinity;
  let bestPref = false;
  for (let i = start; i < sorted.length; i++) {
    const note = sorted[i];
    if (note.beat - aroundBeat > windowBeats) break;
    if (note.hit || note.missed || note.ignored || !filter(note)) continue;
    const abs = Math.abs(note.beat - aroundBeat);
    if (abs > windowBeats) continue;
    const pref = preferredPiece != null && note.piece === preferredPiece;
    const tie = Math.abs(abs - bestAbs) < 1e-4;
    if (
      best == null ||
      abs < bestAbs - 1e-4 ||
      (tie && pref && !bestPref) ||
      (tie && pref === bestPref && note.id < best.id)
    ) {
      best = note;
      bestAbs = abs;
      bestPref = pref;
    }
  }
  return best;
}

/**
 * All unhit notes at the same musical moment (within `chordEps` beats of `targetBeat`).
 * Used by Level 1 ("Orgulho da Mamãe") so one timely hit clears simultaneous notes.
 */
export function chordUnhitAt(
  sorted: readonly RuntimeNote[],
  targetBeat: number,
  filter: (note: RuntimeNote) => boolean,
  chordEps = 0.02,
): RuntimeNote[] {
  if (!sorted.length) return [];
  const start = lowerBoundBeat(sorted, targetBeat - chordEps);
  const chord: RuntimeNote[] = [];
  for (let i = start; i < sorted.length; i++) {
    const note = sorted[i];
    if (note.beat - targetBeat > chordEps) break;
    if (note.hit || note.missed || note.ignored || !filter(note)) continue;
    chord.push(note);
  }
  return chord;
}

/**
 * Unhit notes whose AudioContext time is strictly before `deadlineAc`, in spawn order.
 * `timeAt` must be monotonic with beat. Notes at or after the deadline are left for a later frame.
 */
export function collectOverdue(
  sorted: readonly RuntimeNote[],
  deadlineAc: number,
  timeAt: (beat: number) => number,
): RuntimeNote[] {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (timeAt(sorted[mid].beat) < deadlineAc) lo = mid + 1;
    else hi = mid;
  }
  if (lo === 0) return [];
  const due: RuntimeNote[] = [];
  for (let i = 0; i < lo; i++) {
    const note = sorted[i];
    if (!note.hit && !note.missed && !note.ignored) due.push(note);
  }
  if (due.length > 1) due.sort((a, b) => a.id - b.id);
  return due;
}
