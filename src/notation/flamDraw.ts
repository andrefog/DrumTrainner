import { computeFlamGraceGeometry, type FlamGraceGeometry } from "./flamGeometry";

export function drawFlamGraceNote(
  ctx: CanvasRenderingContext2D,
  mainX: number,
  mainY: number,
  mainRadius: number,
  color: string,
  options?: { offsetPx?: number; stemHeight?: number; cymbal?: boolean },
): FlamGraceGeometry {
  const geometry = computeFlamGraceGeometry(mainX, mainY, mainRadius, options);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (options?.cymbal) {
    const r = geometry.graceRx * 0.74;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(geometry.graceX - r, geometry.graceY - r);
    ctx.lineTo(geometry.graceX + r, geometry.graceY + r);
    ctx.moveTo(geometry.graceX + r, geometry.graceY - r);
    ctx.lineTo(geometry.graceX - r, geometry.graceY + r);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.ellipse(geometry.graceX, geometry.graceY, geometry.graceRx, geometry.graceRy, -0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.moveTo(geometry.stemX, geometry.stemBottom);
  ctx.lineTo(geometry.stemX, geometry.stemTop);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(geometry.flag.x, geometry.flag.y);
  ctx.quadraticCurveTo(geometry.flag.cx, geometry.flag.cy, geometry.flag.tipX, geometry.flag.tipY);
  ctx.stroke();

  ctx.lineWidth = 1.55;
  ctx.beginPath();
  ctx.moveTo(geometry.slash.x1, geometry.slash.y1);
  ctx.lineTo(geometry.slash.x2, geometry.slash.y2);
  ctx.stroke();

  ctx.lineWidth = 1.55;
  ctx.beginPath();
  ctx.moveTo(geometry.slur.x1, geometry.slur.y1);
  ctx.quadraticCurveTo(geometry.slur.cx, geometry.slur.cy, geometry.slur.x2, geometry.slur.y2);
  ctx.stroke();
  ctx.restore();
  return geometry;
}
