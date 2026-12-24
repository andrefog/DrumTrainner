import { roundRect } from "./helpers";

/** How far past the 3D highway bottom edge (depthT = 1) a missed note continues descending. */
export const MISSED_MAX_DEPTH_T = 1.135;

/** Dimmed (disabled-piece) notes fade out at the end of the track instead of falling past it. */
export const DIMMED_MAX_DEPTH_T = 0.99;

/** Unmissed notes stay visible briefly past depthT = 1 so fast-BPM notes never blink before scanMisses. */
const ACTIVE_GRACE_DEPTH_T = 1.05;

export type RunoffState = {
  visible: boolean;
  /** Opacity multiplier in [0, 1] for the note and its miss marker. */
  alpha: number;
  /** True once the note has moved past the end of the track. */
  pastTrack: boolean;
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

/**
 * Visibility and fade curve for a 3D highway note.
 * Missed notes keep descending past the end of the track (depthT = 1) so the player can
 * see which piece was missed, then fade smoothly near the bottom of the canvas.
 */
export function missedRunoff3D(depthT: number, missed: boolean, dimmed: boolean): RunoffState {
  if (depthT < 0.06) return { visible: false, alpha: 0, pastTrack: false };
  if (dimmed) {
    if (depthT > DIMMED_MAX_DEPTH_T) return { visible: false, alpha: 0, pastTrack: false };
    const fade = depthT <= 0.92 ? 1 : clamp01((DIMMED_MAX_DEPTH_T - depthT) / (DIMMED_MAX_DEPTH_T - 0.92));
    return { visible: fade > 0.01, alpha: fade, pastTrack: false };
  }
  if (!missed) {
    if (depthT > ACTIVE_GRACE_DEPTH_T) return { visible: false, alpha: 0, pastTrack: depthT > 1 };
    const fade = depthT <= 1.01 ? 1 : clamp01((ACTIVE_GRACE_DEPTH_T - depthT) / (ACTIVE_GRACE_DEPTH_T - 1.01));
    return { visible: fade > 0.01, alpha: fade, pastTrack: depthT > 1 };
  }
  if (depthT > MISSED_MAX_DEPTH_T) return { visible: false, alpha: 0, pastTrack: true };
  const fadeStart = 1.055;
  const fade = depthT <= fadeStart ? 1 : clamp01((MISSED_MAX_DEPTH_T - depthT) / (MISSED_MAX_DEPTH_T - fadeStart));
  return { visible: fade > 0.01, alpha: fade, pastTrack: depthT > 1 };
}

/** Hit-line X coordinate in 2D Melodics mode, leaving room on the left for missed-note runoff. */
export function melodicsHitX(width: number): number {
  if (width < 220) return Math.max(36, Math.round(width * 0.2));
  return Math.max(76, Math.min(116, Math.round(width * 0.13)));
}

/**
 * Visibility and fade curve for a 2D horizontal lane note moving right-to-left past `hitX`.
 * Missed notes keep gliding past the hit line into the left runoff gutter before fading out.
 */
export function missedRunoff2D(x: number, hitX: number, missed: boolean, dimmed: boolean): RunoffState {
  if (dimmed) {
    const cutoff = hitX - 10;
    if (x < cutoff) return { visible: false, alpha: 0, pastTrack: false };
    const fade = x >= hitX ? 1 : clamp01((x - cutoff) / 10);
    return { visible: fade > 0.01, alpha: fade, pastTrack: false };
  }
  if (!missed) {
    const graceCutoff = hitX - Math.max(28, hitX * 0.45);
    if (x < graceCutoff) return { visible: false, alpha: 0, pastTrack: x < hitX };
    const fadeStart = hitX - Math.max(12, hitX * 0.2);
    const fade = x >= fadeStart ? 1 : clamp01((x - graceCutoff) / Math.max(1, fadeStart - graceCutoff));
    return { visible: fade > 0.01, alpha: fade, pastTrack: x < hitX };
  }
  const minX = 4;
  if (x < minX) return { visible: false, alpha: 0, pastTrack: true };
  const fadeStart = Math.max(minX + 12, hitX * 0.36);
  const fade = x >= fadeStart ? 1 : clamp01((x - minX) / Math.max(1, fadeStart - minX));
  return { visible: fade > 0.01, alpha: fade, pastTrack: x < hitX };
}

/**
 * Bold corner-to-corner red X across a missed note symbol.
 * Uses a dark-crimson outer casing so the two red strokes stay crisp even over red/orange pieces.
 */
export function drawMissedCross(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  width: number,
  height: number,
  alpha: number,
) {
  if (alpha <= 0.01) return;
  const rx = Math.max(11, width * 0.54);
  const ry = Math.max(11, height * 0.58);
  const strokeW = Math.max(3.2, Math.min(4.6, Math.min(rx, ry) * 0.28));

  ctx.save();
  ctx.lineCap = "round";

  // Subtle crimson halo behind the X so the error reads immediately in peripheral vision
  ctx.globalAlpha = alpha * 0.26;
  ctx.fillStyle = "#ef4444";
  roundRect(ctx, cx - rx - 2, cy - ry - 2, (rx + 2) * 2, (ry + 2) * 2, Math.min(10, rx, ry));
  ctx.fill();

  const traceX = () => {
    ctx.beginPath();
    ctx.moveTo(cx - rx, cy - ry);
    ctx.lineTo(cx + rx, cy + ry);
    ctx.moveTo(cx + rx, cy - ry);
    ctx.lineTo(cx - rx, cy + ry);
  };

  // High-contrast dark casing so the red X stands out even on red/orange pads
  ctx.globalAlpha = alpha * 0.88;
  ctx.strokeStyle = "rgba(32, 8, 18, 0.9)";
  ctx.lineWidth = strokeW + 3;
  traceX();
  ctx.stroke();

  // Main vivid red strokes from corner to corner
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = "#ff2a3c";
  ctx.lineWidth = strokeW;
  traceX();
  ctx.stroke();

  ctx.restore();
}
