import type { CountInView, ScheduledClick } from "./countIn";

export type CountPose = {
  /** 0 = sticks raised and apart, 1 = sticks clicked together. */
  closure: number;
  /** 0..1 nod on the final click. The metalhead uses it as a headbang. */
  headbang: number;
  /** Overlay opacity. Fades across the last beats so the highway shows before beat 1. */
  opacity: number;
  label: string;
};

/** How many beats at the end of the count-off the overlay spends fading out. */
export function countInFadeBeats(beatsPerBar: number): number {
  const beats = Number.isFinite(beatsPerBar) ? Math.max(1, beatsPerBar) : 4;
  return Math.min(2, Math.max(1, beats / 2));
}

/** 1 until the last beats of the pattern, then a linear fade to 0 at the downbeat. */
export function countInOpacity(elapsedBeats: number, spanBeats: number, beatsPerBar: number): number {
  if (!(spanBeats > 0) || !Number.isFinite(elapsedBeats)) return 0;
  if (elapsedBeats <= 0) return 1;
  if (elapsedBeats >= spanBeats) return 0;
  const fade = Math.min(countInFadeBeats(beatsPerBar), spanBeats);
  const start = spanBeats - fade;
  if (elapsedBeats <= start) return 1;
  return 1 - (elapsedBeats - start) / fade;
}

/**
 * Pose at an AudioContext time. Every value comes from the scheduled click times,
 * so the picture stays on the sticks instead of a separate animation clock.
 */
export function countInPose(now: number, view: CountInView): CountPose {
  const beatSec = view.beatSec > 0 ? view.beatSec : 0.5;
  const elapsed = beatSec > 0 ? (now - view.origin) / beatSec : 0;
  return {
    closure: closureAt(now, view.clicks, beatSec),
    headbang: headbangAt(now, view.clicks, beatSec),
    opacity: countInOpacity(elapsed, view.spanBeats, view.beatsPerBar),
    label: labelAt(now, view),
  };
}

function labelAt(now: number, view: CountInView): string {
  if (!view.clicks.length || now >= view.downbeat) return "";
  let label = "";
  for (const click of view.clicks) {
    if (click.when <= now + 1e-4) label = click.label;
    else break;
  }
  return label;
}

function closureAt(now: number, clicks: readonly ScheduledClick[], beatSec: number): number {
  let best = 0;
  for (const click of clicks) best = Math.max(best, oneClosure(now - click.when, beatSec));
  return best;
}

/** Rise into the click, then fall back to the raised sticks. */
function oneClosure(dt: number, beatSec: number): number {
  const attack = beatSec * 0.12;
  const release = beatSec * 0.22;
  if (dt < -attack || dt > release) return 0;
  if (dt <= 0) return 1 - -dt / attack;
  return 1 - dt / release;
}

function headbangAt(now: number, clicks: readonly ScheduledClick[], beatSec: number): number {
  const last = clicks[clicks.length - 1];
  if (!last) return 0;
  const dt = now - last.when;
  const window = beatSec * 0.55;
  if (dt < 0 || dt > window) return 0;
  return Math.sin((dt / window) * Math.PI);
}
