import { roundRect } from "./helpers";

/**
 * Rounded gem with a soft halo. No shadow blur: one extra fill is enough on a tablet.
 * The caller sets globalAlpha, including the fade for a disabled piece.
 */
export function drawGlowPad(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  width: number,
  height: number,
  color: string,
  glow: boolean,
) {
  const w = Math.max(8, width);
  const h = Math.max(8, height);
  const radius = Math.min(12, w / 2, h / 2);
  const x = cx - w / 2;
  const y = cy - h / 2;
  if (glow) {
    ctx.save();
    ctx.globalAlpha *= 0.4;
    ctx.fillStyle = color;
    roundRect(ctx, x - w * 0.12, y - h * 0.34, w * 1.24, h * 1.68, radius + 4);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = color;
  roundRect(ctx, x, y, w, h, radius);
  ctx.fill();
  ctx.save();
  ctx.globalAlpha *= 0.32;
  ctx.fillStyle = "#ffffff";
  roundRect(ctx, x + w * 0.16, y + h * 0.14, w * 0.68, Math.max(3, h * 0.24), radius);
  ctx.fill();
  ctx.restore();
}
