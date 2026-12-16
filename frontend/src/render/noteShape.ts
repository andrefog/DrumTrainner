import type { PieceDef } from "../pieces/mapping";
import { roundRect } from "./helpers";

/**
 * Formas mode. One silhouette per piece kind, the same in 2D and 3D:
 * a wide bar for the kick, a diamond for cymbals, a circle for drums.
 * The caller sets fillStyle and globalAlpha (fade and misses).
 */
export function drawPieceShape(
  ctx: CanvasRenderingContext2D,
  kind: PieceDef["kind"],
  x: number,
  y: number,
  size: number,
  laneW: number,
  color: string,
) {
  ctx.fillStyle = color;
  const radius = Math.max(6, size * 0.42);
  if (kind === "kick") {
    const height = Math.max(10, size * 0.4);
    const width = Math.max(height * 2.1, Math.min(laneW * 0.62, size * 1.7));
    roundRect(ctx, x - width / 2, y - height / 2, width, height, 5);
    ctx.fill();
    return;
  }
  if (kind.includes("cymbal")) {
    ctx.beginPath();
    ctx.moveTo(x, y - radius);
    ctx.lineTo(x + radius, y);
    ctx.lineTo(x, y + radius * 0.55);
    ctx.lineTo(x - radius, y);
    ctx.closePath();
    ctx.fill();
    if (kind === "cymbal_open") {
      ctx.strokeStyle = "#fff7a0";
      ctx.lineWidth = Math.max(2, size * 0.08);
      ctx.beginPath();
      ctx.arc(x, y, radius + size * 0.14, 0, Math.PI * 2);
      ctx.stroke();
    }
    return;
  }
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

/** Pale ring so an open hi-hat stands out on the shared Chimbal lane. */
export function strokeOpenHatBorder(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  ctx.save();
  ctx.strokeStyle = "#fff7a0";
  ctx.lineWidth = 3;
  roundRect(ctx, x - width / 2 - 3, y - height / 2 - 3, width + 6, height + 6, 10);
  ctx.stroke();
  ctx.restore();
}
