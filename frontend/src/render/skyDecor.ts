import { decorationClearsHud, markClearsRoad, type StagePalette } from "./stageLook";

type SkyMark = {
  kind: "star" | "dot" | "cloud" | "note";
  x: number;
  y: number;
  s: number;
};

/** Fixed sky marks. Positions are fractions of the stage. Nothing here animates. */
const SKY_MARKS: readonly SkyMark[] = [
  { kind: "star", x: 0.05, y: 0.035, s: 1.05 },
  { kind: "dot", x: 0.1, y: 0.07, s: 0.7 },
  { kind: "star", x: 0.17, y: 0.028, s: 0.72 },
  { kind: "dot", x: 0.24, y: 0.055, s: 0.45 },
  { kind: "star", x: 0.76, y: 0.04, s: 0.88 },
  { kind: "dot", x: 0.84, y: 0.065, s: 0.5 },
  { kind: "star", x: 0.92, y: 0.03, s: 1 },
  { kind: "dot", x: 0.97, y: 0.075, s: 0.55 },
  { kind: "cloud", x: 0.1, y: 0.14, s: 1 },
  { kind: "cloud", x: 0.86, y: 0.18, s: 0.78 },
  { kind: "note", x: 0.04, y: 0.28, s: 1 },
  { kind: "note", x: 0.955, y: 0.34, s: 0.82 },
  { kind: "star", x: 0.028, y: 0.46, s: 0.66 },
  { kind: "star", x: 0.972, y: 0.52, s: 0.74 },
  { kind: "dot", x: 0.06, y: 0.6, s: 0.4 },
  { kind: "dot", x: 0.95, y: 0.66, s: 0.48 },
];

type RoadSpan = { left: number; right: number };

/**
 * Sky gradient, then the Infantil stars and clouds that clear the road.
 * Marks are static, so prefers-reduced-motion has nothing to turn off.
 */
export function drawHighwayBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  palette: StagePalette,
  roadAt: (y: number) => RoadSpan,
  topY: number,
  bottomY: number,
) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, palette.skyTop);
  if (palette.skyMid) sky.addColorStop(0.55, palette.skyMid);
  sky.addColorStop(1, palette.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  if (!palette.decor) return;

  for (const mark of SKY_MARKS) {
    const x = mark.x * w;
    const y = mark.y * h;
    if (!decorationClearsHud(x, y, w, h)) continue;
    const road = roadAt(y);
    const pad = mark.kind === "cloud" ? 34 * mark.s : mark.kind === "note" ? 14 * mark.s : 8 * mark.s;
    if (!markClearsRoad(x, y, pad, road.left, road.right, topY, bottomY)) continue;
    paintMark(ctx, mark, x, y);
  }
}

function paintMark(ctx: CanvasRenderingContext2D, mark: SkyMark, x: number, y: number) {
  ctx.save();
  const s = mark.s;
  if (mark.kind === "dot") {
    ctx.fillStyle = "rgba(255, 250, 220, 0.9)";
    ctx.beginPath();
    ctx.arc(x, y, 2.2 * s, 0, Math.PI * 2);
    ctx.fill();
  } else if (mark.kind === "star") {
    ctx.fillStyle = "rgba(255, 244, 186, 0.92)";
    fillStar(ctx, x, y, 7 * s);
  } else if (mark.kind === "cloud") {
    ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
    fillBlob(ctx, x, y, 15 * s, 9 * s);
    fillBlob(ctx, x + 16 * s, y - 4 * s, 18 * s, 11 * s);
    fillBlob(ctx, x + 30 * s, y + 2 * s, 13 * s, 8 * s);
  } else {
    ctx.fillStyle = "rgba(255, 236, 170, 0.88)";
    ctx.strokeStyle = "rgba(255, 236, 170, 0.88)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y + 7 * s, 6 * s, 4 * s, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + 5 * s, y + 5 * s);
    ctx.lineTo(x + 5 * s, y - 10 * s);
    ctx.stroke();
  }
  ctx.restore();
}

function fillBlob(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function fillStar(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const reach = i % 2 === 0 ? radius : radius * 0.42;
    const px = x + Math.cos(angle) * reach;
    const py = y + Math.sin(angle) * reach;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}
