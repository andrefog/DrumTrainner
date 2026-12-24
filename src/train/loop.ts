/** Minimum A–B span so a loop cannot collapse into a click. */
export const MIN_LOOP_SEC = 0.25;

export type LoopMarks = {
  aSec: number | null;
  bSec: number | null;
  enabled: boolean;
};

export function emptyLoop(): LoopMarks {
  return { aSec: null, bSec: null, enabled: false };
}

function roundSec(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.round(value * 1000) / 1000;
}

export function withMark(marks: LoopMarks, which: "a" | "b", positionSec: number): LoopMarks {
  const next: LoopMarks = {
    ...marks,
    [which === "a" ? "aSec" : "bSec"]: roundSec(positionSec),
  };
  if (!activeLoopSpan(next)) next.enabled = false;
  return next;
}

/** Ordered span when the loop is armed and long enough to play. */
export function activeLoopSpan(marks: LoopMarks): { a: number; b: number } | null {
  if (!marks.enabled) return null;
  return spanPreview(marks);
}

/** A and B swapped into order, even when the loop is not armed yet. */
export function spanPreview(marks: LoopMarks): { a: number; b: number } | null {
  if (marks.aSec == null || marks.bSec == null) return null;
  const a = Math.min(marks.aSec, marks.bSec);
  const b = Math.max(marks.aSec, marks.bSec);
  if (b - a < MIN_LOOP_SEC) return null;
  return { a, b };
}

export function toggleLoop(marks: LoopMarks): { marks: LoopMarks; error: string | null } {
  if (marks.enabled) return { marks: { ...marks, enabled: false }, error: null };
  if (!spanPreview(marks)) {
    return { marks, error: "Arraste um trecho na partitura (pelo menos 0,25 s)." };
  }
  return { marks: { ...marks, enabled: true }, error: null };
}

export function clearLoop(): LoopMarks {
  return emptyLoop();
}

/**
 * Playhead inside one pattern pass. Imported charts (`once`) use the file clock.
 * Presets keep looping musically, so the bar shows the position inside the pattern.
 */
export function positionInPattern(fileSec: number, patternSec: number, once: boolean): number {
  if (!Number.isFinite(fileSec)) return 0;
  if (once || !(patternSec > 0)) return Math.max(0, fileSec);
  const local = fileSec % patternSec;
  return local < 0 ? local + patternSec : local;
}

export function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const minutes = Math.floor(sec / 60);
  const seconds = Math.floor(sec % 60);
  const tenth = Math.floor((sec - Math.floor(sec)) * 10);
  return `${minutes}:${String(seconds).padStart(2, "0")}.${tenth}`;
}
