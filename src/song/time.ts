import type { Song, TempoEvent } from "./types";

export type TempoSpan = { beat: number; bpm: number };

/** Quarter notes in one bar. 4/4 → 4, 6/8 → 3, 3/4 → 3. */
export function quartersPerBar(numerator: number, denominator: number): number {
  if (!(numerator > 0) || !(denominator > 0)) return 4;
  const raw = (numerator * 4) / denominator;
  if (!Number.isFinite(raw) || raw <= 0) return 4;
  const rounded = Math.round(raw);
  return Math.abs(raw - rounded) < 1e-6 ? rounded : raw;
}

export function splitQuarter(quarter: number, quartersInBar: number): { bar: number; t: number } {
  const bpb = quartersInBar > 0 ? quartersInBar : 4;
  let bar = Math.floor(quarter / bpb + 1e-8);
  let t = quarter - bar * bpb;
  if (t < 1e-6) t = 0;
  if (t > bpb - 1e-6) {
    bar += 1;
    t = 0;
  }
  return { bar, t: Math.round(t * 1e6) / 1e6 };
}

/** Tempo events as quarter-note spans. The first span always starts at beat 0. */
export function normalizeTempoMap(tempos: TempoEvent[], resolution: number): TempoSpan[] {
  const ppq = resolution > 0 ? resolution : 480;
  const sorted = [...tempos]
    .filter((event) => event.bpm > 0 && Number.isFinite(event.bpm) && Number.isFinite(event.tick))
    .sort((a, b) => a.tick - b.tick);
  const spans: TempoSpan[] = sorted.map((event) => ({
    beat: event.tick / ppq,
    bpm: event.bpm,
  }));
  if (!spans.length) spans.push({ beat: 0, bpm: 120 });
  if (spans[0].beat > 0) spans.unshift({ beat: 0, bpm: 120 });
  const merged: TempoSpan[] = [];
  for (const span of spans) {
    const last = merged[merged.length - 1];
    if (last && Math.abs(last.beat - span.beat) < 1e-9) last.bpm = span.bpm;
    else merged.push({ beat: span.beat, bpm: span.bpm });
  }
  return merged;
}

/** Seconds from beat 0 to `beat`, not including the song offset. */
export function musicalSecondsAtBeat(beat: number, spans: TempoSpan[]): number {
  if (!spans.length) return (beat * 60) / 120;
  if (beat <= spans[0].beat) {
    return ((beat - spans[0].beat) * 60) / spans[0].bpm;
  }
  let seconds = 0;
  for (let i = 0; i < spans.length; i++) {
    const start = spans[i].beat;
    const bpm = spans[i].bpm;
    const end = i + 1 < spans.length ? spans[i + 1].beat : Number.POSITIVE_INFINITY;
    if (beat <= start) break;
    const segEnd = Math.min(beat, end);
    seconds += ((segEnd - start) * 60) / bpm;
    if (beat <= end) break;
  }
  return seconds;
}

/** Inverse of {@link musicalSecondsAtBeat}. */
export function beatAtMusicalSeconds(musicalSec: number, spans: TempoSpan[]): number {
  if (!spans.length) return musicalSec * (120 / 60);
  if (musicalSec < 0) {
    return spans[0].beat + musicalSec * (spans[0].bpm / 60);
  }
  let acc = 0;
  for (let i = 0; i < spans.length; i++) {
    const start = spans[i].beat;
    const bpm = spans[i].bpm;
    const next = i + 1 < spans.length ? spans[i + 1].beat : Number.POSITIVE_INFINITY;
    const segSec = ((next - start) * 60) / bpm;
    if (musicalSec <= acc + segSec + 1e-9 || !Number.isFinite(next)) {
      return start + (musicalSec - acc) * (bpm / 60);
    }
    acc += segSec;
  }
  const last = spans[spans.length - 1];
  return last.beat;
}

/** Musical time rounded to the nearest microsecond, matching chart `note.time`. */
export function roundSec(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

export function secondsAtTick(
  tick: number,
  resolution: number,
  tempos: TempoEvent[],
  offsetSec = 0,
): number {
  const spans = normalizeTempoMap(tempos, resolution);
  return musicalSecondsAtBeat(tick / (resolution > 0 ? resolution : 480), spans) + offsetSec;
}

/**
 * Transport beat when the audio file is at position 0.
 * A positive offset (chart delayed) yields a negative beat so the audio
 * can start before the first note. A negative offset starts at beat 0
 * and the audio is delayed instead.
 */
export function transportStartBeat(spans: TempoSpan[], offsetSec: number): number {
  return Math.min(0, beatAtMusicalSeconds(-offsetSec, spans));
}

export function transportFromSong(song: Song): { tempos: TempoSpan[]; offsetSec: number } {
  return {
    tempos: normalizeTempoMap(song.tempo, song.resolution),
    offsetSec: song.offsetMs / 1000,
  };
}
