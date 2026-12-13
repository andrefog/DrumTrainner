/** One drum hit inside a bar. `t` is beats from the downbeat. */
export type SheetNote = { piece: string; t: number };

export type SourceBar = {
  notes: SheetNote[];
  section: string | null;
};

export type SheetForm = "compact" | "expanded";

export type SheetMeasure = {
  kind: "written" | "simile";
  /** Source bar whose notes (or silence) this cell stands for. */
  source: number;
  section: string | null;
  repeatStart: boolean;
  repeatEnd: boolean;
  /** Printed engraving, e.g. "repeat 8X". */
  repeatText: string | null;
};

export type SheetLayout = {
  form: SheetForm;
  measures: SheetMeasure[];
  /** Source bar index → measure index. Repeated bars share a cell. */
  barToMeasure: number[];
};

const TICKS_PER_BEAT = 480;

/** Stable identity of a bar. Note order and sub-tick drift do not matter. */
export function barFingerprint(notes: readonly SheetNote[]): string {
  return notes
    .map((note) => `${note.piece}@${Math.round(note.t * TICKS_PER_BEAT)}`)
    .sort()
    .join("|");
}

export function repeatLabel(times: number): string {
  return `repeat ${times}X`;
}

export function barsFromScore(score: {
  notes: readonly { bar: number; t: number; piece: string }[];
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
    bars[note.bar].notes.push({ piece: note.piece, t: note.t });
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
      measures: bars.map((bar, source) => measure("written", source, bar.section)),
      barToMeasure: bars.map((_, index) => index),
    };
  }
  return { form, ...compactBars(bars) };
}

function compactBars(bars: readonly SourceBar[]): Pick<SheetLayout, "measures" | "barToMeasure"> {
  const keys = bars.map((bar) => barFingerprint(bar.notes));
  const measures: SheetMeasure[] = [];
  const barToMeasure = new Array<number>(bars.length);
  let index = 0;
  while (index < bars.length) {
    const found = findRepeat(keys, index);
    if (!found) {
      barToMeasure[index] = measures.length;
      measures.push(measure("written", index, bars[index].section));
      index += 1;
      continue;
    }
    emitRegion(bars, keys, index, found.len, found.times, measures, barToMeasure);
    index += found.len * found.times;
  }
  return { measures, barToMeasure };
}

/**
 * Longest run of a short phrase, preferring the smallest cell when two
 * readings cover the same bars (eight identical bars → one bar × 8).
 */
function findRepeat(keys: readonly string[], start: number): { len: number; times: number } | null {
  const remain = keys.length - start;
  const maxLen = Math.min(8, Math.floor(remain / 2));
  let best: { len: number; times: number; cover: number } | null = null;
  for (let len = 1; len <= maxLen; len++) {
    if (best && best.cover === remain) break;
    let times = 1;
    while (start + (times + 1) * len <= keys.length && sliceEquals(keys, start, start + times * len, len)) {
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
  keys: readonly string[],
  start: number,
  len: number,
  times: number,
  measures: SheetMeasure[],
  barToMeasure: number[],
) {
  if (len === 1 && times >= 5) {
    const at = measures.length;
    const cell = measure("written", start, bars[start].section);
    cell.repeatStart = true;
    cell.repeatEnd = true;
    cell.repeatText = repeatLabel(times);
    measures.push(cell);
    for (let n = 0; n < times; n++) barToMeasure[start + n] = at;
    return;
  }
  if (len === 1) {
    barToMeasure[start] = measures.length;
    measures.push(measure("written", start, bars[start].section));
    for (let n = 1; n < times; n++) {
      barToMeasure[start + n] = measures.length;
      measures.push(measure("simile", start + n, bars[start + n].section));
    }
    return;
  }

  const copyStart = measures.length;
  const local: number[] = new Array(len);
  let offset = 0;
  while (offset < len) {
    let run = 1;
    while (offset + run < len && keys[start + offset + run] === keys[start + offset]) run += 1;
    local[offset] = measures.length;
    measures.push(measure("written", start + offset, bars[start + offset].section));
    for (let n = 1; n < run; n++) {
      local[offset + n] = measures.length;
      measures.push(measure("simile", start + offset + n, bars[start + offset + n].section));
    }
    offset += run;
  }
  measures[copyStart].repeatStart = true;
  const end = measures.length - 1;
  measures[end].repeatEnd = true;
  measures[end].repeatText = repeatLabel(times);
  for (let time = 0; time < times; time++) {
    for (let step = 0; step < len; step++) barToMeasure[start + time * len + step] = local[step];
  }
}

function measure(kind: SheetMeasure["kind"], source: number, section: string | null): SheetMeasure {
  return { kind, source, section, repeatStart: false, repeatEnd: false, repeatText: null };
}
