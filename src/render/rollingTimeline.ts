/**
 * Shared horizontal timeline geometry consumed identically by BOTH:
 * 1) Top 2D rolling drum lanes (`drawRolling2DLanes`)
 * 2) Bottom 5-line rolling percussion staff (`drawRollingPracticeStaff`)
 *
 * Guarantees pixel-perfect vertical alignment: for any `absTimeSec` and `continuousTimeSec`,
 * `rollingTimeToX(...)` returns the exact same X coordinate on both canvases.
 */

export type RollingTimelineMetrics = {
  readonly width: number;
  readonly hitX: number;
  readonly pxPerSecond: number;
  readonly pxPerBeat: number;
  readonly visibleBeats: number;
  readonly lookaheadSec: number;
  readonly pastSec: number;
};

/**
 * Pure layout calculation for the synchronized 2D + Staff rolling timeline.
 * Zero DOM reads — safe to call inside `requestAnimationFrame`.
 */
export function computeRollingTimelineMetrics(
  trackWidth: number,
  bpm: number,
): RollingTimelineMetrics {
  const width = Math.max(220, trackWidth);
  const safeBpm = Number.isFinite(bpm) && bpm > 0 ? bpm : 120;
  const beatsPerSec = safeBpm / 60;
  const secPerBeat = 60 / safeBpm;

  // Fixed Hit Line on the left, leaving room for judged/missed runoff while dedicating ~82% to lookahead.
  const hitX = Math.max(76, Math.min(168, Math.round(width * 0.18)));
  const rightSpan = Math.max(120, width - hitX - 20);

  // Fluid horizontal density: ~4 beats on compact phones, ~8 beats on tablets/laptops, ~10 beats on ultrawide.
  const visibleBeats = Math.max(4, Math.min(10, rightSpan / 92));
  const pxPerBeat = rightSpan / visibleBeats;
  const pxPerSecond = pxPerBeat * beatsPerSec;

  const lookaheadSec = ((width - hitX + 48) / pxPerBeat) * secPerBeat;
  const pastSec = ((hitX + 40) / pxPerBeat) * secPerBeat;

  return {
    width,
    hitX,
    pxPerSecond,
    pxPerBeat,
    visibleBeats,
    lookaheadSec,
    pastSec,
  };
}

/**
 * Maps any unrolled continuous time (`absTimeSec`) to its exact horizontal X pixel coordinate
 * relative to the fixed Hit Line (`metrics.hitX`).
 */
export function rollingTimeToX(
  absTimeSec: number,
  continuousTimeSec: number,
  metrics: Pick<RollingTimelineMetrics, "hitX" | "pxPerSecond">,
): number {
  return metrics.hitX + (absTimeSec - continuousTimeSec) * metrics.pxPerSecond;
}
