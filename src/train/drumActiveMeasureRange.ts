import { quartersPerBar } from "../song/time";
import type { TimeSignatureEvent } from "../song/types";
import type { PieceId } from "../types/score";

/** One measure's exact quarter-note beat span in the song's real meter map. */
export type MeasureBoundary = {
  /** 0-based measure index. */
  measure: number;
  /** Measure downbeat in quarter-note beats (inclusive). */
  startBeat: number;
  /** Measure end in quarter-note beats (exclusive). */
  endBeat: number;
  /** Quarter-note beats inside this measure. */
  beatsPerBar: number;
};

/** Inclusive measure range covering all drum activity in a chart. */
export type DrumActiveMeasureRange = {
  /** 0-based index of the first measure containing a drum note. */
  firstDrumMeasure: number;
  /** 0-based index of the last measure containing a drum note. */
  lastDrumMeasure: number;
  /** Downbeat of `firstDrumMeasure` in quarter-note beats (preserves pickups/anacruses). */
  startBeat: number;
  /** End of `lastDrumMeasure` in quarter-note beats (exclusive). */
  endBeat: number;
  /** Total measures covered (`lastDrumMeasure - firstDrumMeasure + 1`). */
  measureCount: number;
};

/**
 * Minimal note shape accepted by {@link drumActiveMeasureRange}.
 * Supports Score notes (`{ bar, t }`), absolute beat notes (`{ beat }`),
 * and Song/MIDI notes (`{ tick }`).
 */
export type DrumActiveNoteInput =
  | { bar: number; t: number; piece?: PieceId | string }
  | { beat: number; piece?: PieceId | string }
  | { tick: number; lane?: string; piece?: PieceId | string };

export type DrumActiveMeasureRangeInput = {
  /**
   * All drum notes of the active chart.
   * Must NOT be filtered by muted/disabled pieces in the bottom piece dock.
   */
  notes: readonly DrumActiveNoteInput[];
  /**
   * Fallback constant time signature (`[numerator, denominator]` or Score's `[quartersPerBar, 4]`)
   * used when neither `measureMap` nor `timeSignatures` is provided.
   */
  timeSignature?: readonly [number, number];
  /**
   * Song-level time signature change events (e.g. `4/4` -> `3/4` or `6/8`).
   * Used to construct exact measure boundaries without assuming fixed `4/4`.
   */
  timeSignatures?: readonly TimeSignatureEvent[];
  /** Ticks per quarter note (defaults to 480). Used for `timeSignatures` and `tick` notes. */
  resolution?: number;
  /** Optional explicit measure map; takes precedence over `timeSignatures` and `timeSignature`. */
  measureMap?: readonly MeasureBoundary[];
  /**
   * Quarter-notes per bar used when decoding `{ bar, t }` Score notes into absolute beats.
   * Defaults to `quartersPerBar(timeSignature[0], timeSignature[1])` (or 4).
   */
  scoreBeatsPerBar?: number;
};

const BEAT_EPS = 1e-6;

/**
 * Build a contiguous measure map from beat 0 through `maxBeat` honoring every time
 * signature change event (4/4, 3/4, 6/8, 5/4, mid-song meter switches, etc.).
 */
export function buildMeasureMap(
  maxBeat: number,
  timeSignatures: readonly TimeSignatureEvent[] | undefined,
  resolution = 480,
  fallbackSignature: readonly [number, number] = [4, 4],
): MeasureBoundary[] {
  const ppq = Number.isFinite(resolution) && resolution > 0 ? resolution : 480;
  const fallbackBpb = quartersPerBar(fallbackSignature[0], fallbackSignature[1]);
  const rawEvents = (timeSignatures ?? [])
    .filter(
      (ev) =>
        Number.isFinite(ev.tick) &&
        ev.tick >= 0 &&
        Number.isFinite(ev.numerator) &&
        ev.numerator > 0 &&
        Number.isFinite(ev.denominator) &&
        ev.denominator > 0,
    )
    .map((ev) => ({
      beat: ev.tick / ppq,
      beatsPerBar: quartersPerBar(ev.numerator, ev.denominator),
    }))
    .sort((a, b) => a.beat - b.beat);

  const events: { beat: number; beatsPerBar: number }[] = [];
  for (const ev of rawEvents) {
    const prev = events[events.length - 1];
    if (prev && Math.abs(prev.beat - ev.beat) < BEAT_EPS) {
      prev.beatsPerBar = ev.beatsPerBar;
    } else {
      events.push(ev);
    }
  }
  if (events.length === 0 || events[0].beat > BEAT_EPS) {
    events.unshift({ beat: 0, beatsPerBar: fallbackBpb });
  }

  const targetBeat = Math.max(0, Number.isFinite(maxBeat) ? maxBeat : 0);
  const measures: MeasureBoundary[] = [];
  let cursor = 0;
  let eventIdx = 0;
  let measureIdx = 0;

  while (cursor <= targetBeat + BEAT_EPS || measures.length === 0) {
    while (eventIdx + 1 < events.length && events[eventIdx + 1].beat <= cursor + BEAT_EPS) {
      eventIdx += 1;
    }
    const bpb = Math.max(0.25, events[eventIdx].beatsPerBar);
    const nextEventBeat =
      eventIdx + 1 < events.length ? events[eventIdx + 1].beat : Number.POSITIVE_INFINITY;
    const rawEnd = cursor + bpb;
    const endBeat =
      nextEventBeat > cursor + BEAT_EPS && nextEventBeat < rawEnd - BEAT_EPS
        ? nextEventBeat
        : rawEnd;
    measures.push({
      measure: measureIdx,
      startBeat: roundBeat(cursor),
      endBeat: roundBeat(endBeat),
      beatsPerBar: roundBeat(endBeat - cursor),
    });
    cursor = endBeat;
    measureIdx += 1;
    if (cursor > targetBeat + BEAT_EPS) break;
  }

  return measures;
}

function roundBeat(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

function noteToQuarterBeat(
  note: DrumActiveNoteInput,
  scoreBpb: number,
  resolution: number,
): number | null {
  if ("piece" in note && note.piece === "") return null;
  if ("beat" in note && typeof note.beat === "number") {
    return Number.isFinite(note.beat) && note.beat >= -BEAT_EPS ? Math.max(0, note.beat) : null;
  }
  if ("tick" in note && typeof note.tick === "number") {
    return Number.isFinite(note.tick) && note.tick >= -BEAT_EPS
      ? Math.max(0, note.tick / resolution)
      : null;
  }
  if ("bar" in note && typeof note.bar === "number" && typeof note.t === "number") {
    if (!Number.isFinite(note.bar) || !Number.isFinite(note.t) || note.bar < 0) return null;
    const clampedT = Math.max(0, note.t);
    return note.bar * scoreBpb + clampedT;
  }
  return null;
}

function findMeasureIndexAtBeat(
  measures: readonly MeasureBoundary[],
  beat: number,
): number {
  let lo = 0;
  let hi = measures.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const m = measures[mid];
    if (beat < m.startBeat - BEAT_EPS) {
      hi = mid - 1;
    } else if (beat >= m.endBeat - BEAT_EPS) {
      lo = mid + 1;
    } else {
      return mid;
    }
  }
  if (beat < measures[0].startBeat) return 0;
  return measures.length - 1;
}

/**
 * Pure helper that computes the drum-active measure interval `[firstDrumMeasure, lastDrumMeasure]`
 * for a chart:
 * - Aligns the start to the downbeat of the measure containing the first drum note
 *   (preserving any pickup/anacrusis inside that measure, while skipping empty intro bars).
 * - Aligns the end to the end of the measure containing the last drum note
 *   (skipping any drumless outro bars).
 * - Respects real meter maps / time signature changes (never assuming fixed 4/4).
 * - Returns `null` when the chart contains zero drum notes.
 */
export function drumActiveMeasureRange(
  input: DrumActiveMeasureRangeInput,
): DrumActiveMeasureRange | null {
  const { notes } = input;
  if (!notes || notes.length === 0) return null;

  const resolution =
    input.resolution != null && Number.isFinite(input.resolution) && input.resolution > 0
      ? input.resolution
      : 480;
  const fallbackSig: readonly [number, number] = input.timeSignature ?? [4, 4];
  const scoreBpb =
    input.scoreBeatsPerBar != null &&
    Number.isFinite(input.scoreBeatsPerBar) &&
    input.scoreBeatsPerBar > 0
      ? input.scoreBeatsPerBar
      : quartersPerBar(fallbackSig[0], fallbackSig[1]);

  let minBeat = Number.POSITIVE_INFINITY;
  let maxBeat = Number.NEGATIVE_INFINITY;

  for (const note of notes) {
    const beat = noteToQuarterBeat(note, scoreBpb, resolution);
    if (beat == null) continue;
    if (beat < minBeat) minBeat = beat;
    if (beat > maxBeat) maxBeat = beat;
  }

  if (!Number.isFinite(minBeat) || !Number.isFinite(maxBeat)) return null;

  const measures =
    input.measureMap && input.measureMap.length > 0
      ? [...input.measureMap].sort((a, b) => a.startBeat - b.startBeat)
      : buildMeasureMap(maxBeat, input.timeSignatures, resolution, fallbackSig);

  if (measures.length === 0) return null;

  const firstIdx = findMeasureIndexAtBeat(measures, minBeat);
  const lastIdx = Math.max(firstIdx, findMeasureIndexAtBeat(measures, maxBeat));
  const firstMeasure = measures[firstIdx];
  const lastMeasure = measures[lastIdx];

  return {
    firstDrumMeasure: firstMeasure.measure,
    lastDrumMeasure: lastMeasure.measure,
    startBeat: firstMeasure.startBeat,
    endBeat: lastMeasure.endBeat,
    measureCount: lastMeasure.measure - firstMeasure.measure + 1,
  };
}

/**
 * Format the PT-BR tooltip/label for the always-visible "Treinar" button
 * distinguishing manual selection, auto-cropped full-song drum range, and empty chart.
 */
export function formatTrainButtonMeta(input: {
  selection: { start: number; end: number } | null;
  drumActiveRange: DrumActiveMeasureRange | null;
}): {
  disabled: boolean;
  tooltip: string;
  rangeLabel: string | null;
} {
  if (input.selection) {
    const first = Math.min(input.selection.start, input.selection.end) + 1;
    const last = Math.max(input.selection.start, input.selection.end) + 1;
    const span = first === last ? `c. ${first}` : `c. ${first}–${last}`;
    return {
      disabled: false,
      tooltip: `Treinar trecho (${span})`,
      rangeLabel: span,
    };
  }
  if (!input.drumActiveRange) {
    return {
      disabled: true,
      tooltip: "Esta música não possui notas de bateria",
      rangeLabel: null,
    };
  }
  const first = input.drumActiveRange.firstDrumMeasure + 1;
  const last = input.drumActiveRange.lastDrumMeasure + 1;
  const span = first === last ? `c. ${first}` : `c. ${first}–${last}`;
  return {
    disabled: false,
    tooltip: `Treinar música (${span}, só bateria)`,
    rangeLabel: span,
  };
}
