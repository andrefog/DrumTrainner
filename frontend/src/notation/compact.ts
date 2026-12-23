import type { Hand } from "../types/score";
import { isFootPiece, type StickingOrigin } from "./sticking";

/** One drum hit inside a bar. `t` is beats from the downbeat. */
export type SheetNote = {
  piece: string;
  t: number;
  hand?: Hand;
  graceHand?: Hand;
  stickingOrigin?: StickingOrigin;
};

export type SourceBar = {
  notes: SheetNote[];
  section: string | null;
};

export type SheetForm = "compact" | "expanded";

export type SheetMeasure = {
  kind: "written";
  /** Source bar whose notes (or silence) this cell stands for. */
  source: number;
  section: string | null;
  repeatStart: boolean;
  repeatEnd: boolean;
  /** Number of passes when this measure closes a repeat block, otherwise null. */
  repeatCount: number | null;
  /** Printed engraving above the closing repeat barline, e.g. "4x". */
  repeatText: string | null;
};

export type SheetLayout = {
  form: SheetForm;
  measures: SheetMeasure[];
  /** Source bar index → measure index. Repeated bars loop back to the same cells on every pass. */
  barToMeasure: number[];
  /** Source bar index → 1-based pass through its repeated region. */
  barToPass: number[];
  /** Source bar index → repeat count of its region, or 1 when written once. */
  barToTimes: number[];
};

export type PlayheadPlace = {
  measure: number;
  pass: number;
  times: number;
};

const TICKS_PER_BEAT = 480;

/** Stable identity of a bar. Note order and sub-tick drift do not matter. */
export function barFingerprint(notes: readonly SheetNote[]): string {
  return notes
    .map((note) => `${note.piece}@${Math.round(note.t * TICKS_PER_BEAT)}${note.hand ? `:${note.hand}` : ""}`)
    .sort()
    .join("|");
}

export function repeatLabel(times: number): string {
  return `${times}x`;
}

export function barsFromScore(score: {
  notes: readonly { bar: number; t: number; piece: string; hand?: Hand; graceHand?: Hand; stickingOrigin?: StickingOrigin }[];
  sections: readonly { name: string; startBar: number; barCount: number }[];
}): SourceBar[] {
  let count = 1;
  for (const section of score.sections) count = Math.max(count, section.startBar + section.barCount);
  for (const note of score.notes) count = Math.max(count, note.bar + 1);
  const bars: SourceBar[] = Array.from({ length: count }, () => ({ notes: [], section: null }));
  for (const section of score.sections) {
    const end = Math.min(count, section.startBar + section.barCount);
    for (let bar = Math.max(0, section.startBar); bar < end; bar++) bars[bar].section = section.name;
  }
  for (const note of score.notes) {
    if (note.bar < 0 || note.bar >= count) continue;
    const foot = isFootPiece(note.piece);
    bars[note.bar].notes.push({
      piece: note.piece,
      t: note.t,
      ...(foot ? {} : { hand: note.hand, graceHand: note.graceHand, stickingOrigin: note.stickingOrigin }),
    });
  }
  return bars;
}

/** Section name on the first measure of each new section, otherwise null. */
export function sectionCaptions(measures: readonly SheetMeasure[]): (string | null)[] {
  const captions: (string | null)[] = [];
  let previous: string | null = null;
  for (const measure of measures) {
    const name = measure.section;
    if (name && name !== previous) {
      captions.push(name);
      previous = name;
    } else captions.push(null);
  }
  return captions;
}

export function layoutSheet(bars: readonly SourceBar[], form: SheetForm): SheetLayout {
  if (form === "expanded") {
    return {
      form,
      measures: bars.map((bar, source) => measure(source, bar.section)),
      barToMeasure: bars.map((_, index) => index),
      barToPass: bars.map(() => 1),
      barToTimes: bars.map(() => 1),
    };
  }
  return { form, ...compactBars(bars) };
}

/** Compact measure, pass, and repeat count for a source bar. */
export function playheadPlace(layout: SheetLayout, bar: number): PlayheadPlace {
  return {
    measure: layout.barToMeasure[bar] ?? 0,
    pass: layout.barToPass[bar] ?? 1,
    times: layout.barToTimes[bar] ?? 1,
  };
}

function compactBars(bars: readonly SourceBar[]): Omit<SheetLayout, "form"> {
  const keys = bars.map((bar) => barFingerprint(bar.notes));
  const sections = bars.map((bar) => bar.section);
  const measures: SheetMeasure[] = [];
  const barToMeasure = new Array<number>(bars.length);
  const barToPass = new Array<number>(bars.length);
  const barToTimes = new Array<number>(bars.length);
  let index = 0;
  while (index < bars.length) {
    const found = findRepeat(keys, sections, index);
    if (!found) {
      barToMeasure[index] = measures.length;
      barToPass[index] = 1;
      barToTimes[index] = 1;
      measures.push(measure(index, bars[index].section));
      index += 1;
      continue;
    }
    emitRegion(bars, index, found.len, found.times, measures, barToMeasure, barToPass, barToTimes);
    index += found.len * found.times;
  }
  return { measures, barToMeasure, barToPass, barToTimes };
}

/**
 * Longest run of a short phrase within the same section, preferring the smallest cell
 * when two readings cover the same bars (e.g. four identical bars → one bar × 4x).
 */
function findRepeat(
  keys: readonly string[],
  sections: readonly (string | null)[],
  start: number,
): { len: number; times: number } | null {
  const section = sections[start];
  let sectionEnd = start + 1;
  while (sectionEnd < keys.length && sections[sectionEnd] === section) {
    sectionEnd += 1;
  }
  const remain = sectionEnd - start;
  const maxLen = Math.min(8, Math.floor(remain / 2));
  let best: { len: number; times: number; cover: number } | null = null;
  for (let len = 1; len <= maxLen; len++) {
    if (best && best.cover === remain) break;
    let times = 1;
    while (start + (times + 1) * len <= sectionEnd && sliceEquals(keys, start, start + times * len, len)) {
      times += 1;
    }
    if (times < 2) continue;
    const cover = len * times;
    if (!best || cover > best.cover) best = { len, times, cover };
  }
  return best ? { len: best.len, times: best.times } : null;
}

function sliceEquals(keys: readonly string[], a: number, b: number, len: number): boolean {
  for (let i = 0; i < len; i++) if (keys[a + i] !== keys[b + i]) return false;
  return true;
}

function emitRegion(
  bars: readonly SourceBar[],
  start: number,
  len: number,
  times: number,
  measures: SheetMeasure[],
  barToMeasure: number[],
  barToPass: number[],
  barToTimes: number[],
) {
  const copyStart = measures.length;
  for (let step = 0; step < len; step++) {
    measures.push(measure(start + step, bars[start + step].section));
  }
  measures[copyStart].repeatStart = true;
  const end = measures.length - 1;
  measures[end].repeatEnd = true;
  measures[end].repeatCount = times;
  measures[end].repeatText = repeatLabel(times);
  for (let time = 0; time < times; time++) {
    for (let step = 0; step < len; step++) {
      const bar = start + time * len + step;
      barToMeasure[bar] = copyStart + step;
      barToPass[bar] = time + 1;
      barToTimes[bar] = times;
    }
  }
}

/** Last expanded (0-based) source bar covered by each visual measure cell. */
export function measureEndBars(layout: SheetLayout): number[] {
  const ends = layout.measures.map((m) => m.source);
  for (let bar = 0; bar < layout.barToMeasure.length; bar++) {
    const measureIndex = layout.barToMeasure[bar];
    if (measureIndex >= 0 && measureIndex < ends.length && bar > ends[measureIndex]) {
      ends[measureIndex] = bar;
    }
  }
  return ends;
}

function measure(source: number, section: string | null): SheetMeasure {
  return {
    kind: "written",
    source,
    section,
    repeatStart: false,
    repeatEnd: false,
    repeatCount: null,
    repeatText: null,
  };
}
