import {
  beatsPerBar,
  chartBarCount,
  type BarSubdivision,
  type SongChart,
} from "./types";

export function meterForBar(chart: SongChart, bar: number): [number, number] {
  const changes = [...(chart.meters ?? [])].sort((a, b) => a.bar - b.bar);
  let current: [number, number] = [chart.timeSignature[0] || 4, chart.timeSignature[1] || 4];
  for (const change of changes) {
    if (change.bar > bar) break;
    current = [change.numerator || 4, change.denominator || 4];
  }
  return current;
}

export function bpmForBar(chart: SongChart, bar: number): number {
  const changes = [...(chart.tempos ?? [])].sort((a, b) => a.bar - b.bar);
  let current = chart.bpm > 0 ? chart.bpm : 120;
  for (const change of changes) {
    if (change.bar > bar) break;
    if (change.bpm > 0) current = change.bpm;
  }
  return current;
}

export function subdivisionForBar(chart: SongChart, bar: number): BarSubdivision {
  const found = chart.subdivisions?.find((item) => item.bar === bar);
  return found?.subdivision ?? "sixteenth";
}

export function beatsForBar(chart: SongChart, bar: number): number {
  return beatsPerBar(meterForBar(chart, bar));
}

export function stepsForBar(chart: SongChart, bar: number): number {
  const beats = beatsForBar(chart, bar);
  return subdivisionForBar(chart, bar) === "triplet"
    ? Math.max(1, Math.round(beats * 3))
    : Math.max(1, Math.round(beats * 4));
}

export function beatFromStep(step: number, chart: SongChart, bar: number): number {
  const steps = stepsForBar(chart, bar);
  const beats = beatsForBar(chart, bar);
  return Math.round(((step * beats) / steps) * 1000) / 1000;
}

export function stepFromBeat(beat: number, chart: SongChart, bar: number): number {
  const steps = stepsForBar(chart, bar);
  const beats = beatsForBar(chart, bar);
  if (beats <= 0) return 0;
  return Math.round((beat * steps) / beats);
}

/** Absolute quarter-note beat from the start of the song. */
export function absoluteBeatAt(chart: SongChart, bar: number, beatInBar: number): number {
  let abs = 0;
  for (let index = 0; index < bar; index++) abs += beatsForBar(chart, index);
  return abs + beatInBar;
}

export function barAtAbsoluteBeat(chart: SongChart, absBeat: number): number {
  const bars = chartBarCount(chart);
  let cursor = 0;
  for (let bar = 0; bar < bars; bar++) {
    const width = beatsForBar(chart, bar);
    if (absBeat < cursor + width - 1e-6) return bar;
    cursor += width;
  }
  return Math.max(0, bars - 1);
}

export function beatInBarAt(chart: SongChart, absBeat: number): { bar: number; beat: number } {
  const bar = barAtAbsoluteBeat(chart, absBeat);
  const start = absoluteBeatAt(chart, bar, 0);
  return { bar, beat: Math.max(0, absBeat - start) };
}

export function songDurationBeats(chart: SongChart): number {
  const bars = chartBarCount(chart);
  let total = 0;
  for (let bar = 0; bar < bars; bar++) total += beatsForBar(chart, bar);
  return Math.max(1, total);
}

export function timeSecAt(chart: SongChart, bar: number, beatInBar: number): number {
  const offset = chart.audio?.offsetSec ?? 0;
  let seconds = offset;
  for (let index = 0; index < bar; index++) {
    seconds += (beatsForBar(chart, index) * 60) / bpmForBar(chart, index);
  }
  seconds += (beatInBar * 60) / bpmForBar(chart, bar);
  return Math.round(seconds * 1000) / 1000;
}

export function tickAt(chart: SongChart, bar: number, beatInBar: number, resolution = 480): number {
  return Math.round(absoluteBeatAt(chart, bar, beatInBar) * resolution);
}
