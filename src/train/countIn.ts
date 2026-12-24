/**
 * Drummer count-off, as data.
 * A style plus a time signature becomes the click list. The clock only schedules those times.
 */

export type CountInStyle = "classic" | "simple" | "off";

export const COUNT_IN_STYLES: readonly CountInStyle[] = ["classic", "simple", "off"];

export const COUNT_IN_LABEL: Record<CountInStyle, string> = {
  classic: "Clássica (2 compassos)",
  simple: "Simples (1 compasso)",
  off: "Desligada",
};

export type CountClick = {
  /** Quarter-note beats from the start of the count-off. 0 is beat 1 of bar 1. */
  beat: number;
  /** On-screen text, shown from this click until the next one. */
  label: string;
  accent: boolean;
};

export type ScheduledClick = CountClick & { when: number };

/** One view of a running count-off. `when` values are AudioContext times. */
export type CountInView = {
  clicks: ScheduledClick[];
  /** AudioContext time of beat 0 of the count-off. */
  origin: number;
  /** Seconds of one quarter, already stretched by the playback rate. */
  beatSec: number;
  /** AudioContext time when the song's beat 1 arrives. */
  downbeat: number;
  spanBeats: number;
  beatsPerBar: number;
  style: Exclude<CountInStyle, "off">;
};

export function isCountInStyle(value: unknown): value is CountInStyle {
  return value === "classic" || value === "simple" || value === "off";
}

/** Felt beats in a bar. 4/4 → 4, 3/4 → 3. Anything unusable becomes 4. */
export function countInBeatsPerBar(beatsPerBar: number): number {
  if (!Number.isFinite(beatsPerBar)) return 4;
  const beats = Math.round(beatsPerBar);
  if (beats < 1) return 4;
  return Math.min(12, beats);
}

export function countInBars(style: CountInStyle): 0 | 1 | 2 {
  if (style === "off") return 0;
  return style === "classic" ? 2 : 1;
}

export function countInSpanBeats(beatsPerBar: number, style: CountInStyle): number {
  return countInBars(style) * countInBeatsPerBar(beatsPerBar);
}

/**
 * Classic is two bars: a slow bar, then one click per beat.
 * 4/4 slow bar clicks beats 1 and 3 ("1 ...", "2 ..."), then "1 2 3 4!".
 * Odd meters (3/4, 5/4) click only beat 1 of the slow bar.
 * Simple is just that second bar.
 */
export function countInClicks(beatsPerBar: number, style: CountInStyle): CountClick[] {
  if (style === "off") return [];
  const beats = countInBeatsPerBar(beatsPerBar);
  if (style === "simple") return quarterClicks(0, beats);
  return [...slowClicks(beats), ...quarterClicks(beats, beats)];
}

export function scheduleCountIn(clicks: readonly CountClick[], origin: number, beatSec: number): ScheduledClick[] {
  const step = beatSec > 0 ? beatSec : 0;
  return clicks.map((click) => ({ ...click, when: origin + click.beat * step }));
}

export function countInDownbeat(spanBeats: number, origin: number, beatSec: number): number {
  return origin + Math.max(0, spanBeats) * (beatSec > 0 ? beatSec : 0);
}

/** Label of the latest click that has already sounded, until the downbeat. */
export function countInLabelAt(now: number, view: Pick<CountInView, "clicks" | "downbeat">): string | null {
  if (!view.clicks.length || !Number.isFinite(now) || now >= view.downbeat) return null;
  let label: string | null = null;
  for (const click of view.clicks) {
    if (click.when <= now + 1e-4) label = click.label;
    else break;
  }
  return label;
}

export function countInBeatDurationSec(bpm: number, rate: number): number {
  const tempo = bpm > 0 ? bpm : 60;
  const speed = rate > 0 ? rate : 1;
  return 60 / (tempo * speed);
}

function slowClicks(beats: number): CountClick[] {
  const indexes = beats % 2 === 1 ? [0] : evenIndexes(beats);
  return indexes.map((beat, index) => ({
    beat,
    label: `${index + 1} ...`,
    accent: index === 0,
  }));
}

function quarterClicks(offset: number, beats: number): CountClick[] {
  const clicks: CountClick[] = [];
  for (let i = 0; i < beats; i++) {
    const last = i === beats - 1;
    clicks.push({
      beat: offset + i,
      label: last ? `${i + 1}!` : `${i + 1}`,
      accent: i === 0 || last,
    });
  }
  return clicks;
}

function evenIndexes(beats: number): number[] {
  const indexes: number[] = [];
  for (let beat = 0; beat < beats; beat += 2) indexes.push(beat);
  return indexes.length ? indexes : [0];
}
