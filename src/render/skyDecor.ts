import { decorationClearsHud, markClearsRoad, type StagePalette } from "./stageLook";

type SkyMark = {
  kind: "star" | "dot" | "cloud" | "note";
  x: number;
  y: number;
  s: number;
};

/** Fixed sky marks. Clouds and notes drift; stars stay put. All of them stay off the road. */
const SKY_MARKS: readonly SkyMark[] = [
  { kind: "star", x: 0.05, y: 0.035, s: 1.05 },
  { kind: "dot", x: 0.1, y: 0.07, s: 0.7 },
  { kind: "star", x: 0.17, y: 0.028, s: 0.72 },
  { kind: "dot", x: 0.24, y: 0.055, s: 0.45 },
  { kind: "star", x: 0.76, y: 0.04, s: 0.88 },
  { kind: "dot", x: 0.84, y: 0.065, s: 0.5 },
  { kind: "star", x: 0.92, y: 0.03, s: 1 },
  { kind: "dot", x: 0.97, y: 0.075, s: 0.55 },
  { kind: "cloud", x: 0.9, y: 0.18, s: 2.8 },
  { kind: "cloud", x: 0.86, y: 0.42, s: 2.4 },
  { kind: "cloud", x: 0.06, y: 0.68, s: 2.2 },
  { kind: "note", x: 0.03, y: 0.3, s: 1.15 },
  { kind: "note", x: 0.96, y: 0.36, s: 0.95 },
  { kind: "note", x: 0.02, y: 0.78, s: 0.8 },
  { kind: "note", x: 0.97, y: 0.72, s: 0.9 },
  { kind: "star", x: 0.028, y: 0.46, s: 0.66 },
  { kind: "star", x: 0.972, y: 0.52, s: 0.74 },
  { kind: "dot", x: 0.06, y: 0.6, s: 0.4 },
  { kind: "dot", x: 0.95, y: 0.66, s: 0.48 },
];

let reducedMotion = false;
if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  reducedMotion = media.matches;
  media.addEventListener("change", () => {
    reducedMotion = media.matches;
  });
}

export function prefersReducedMotion(): boolean {
  return reducedMotion;
}

type RoadSpan = { left: number; right: number };

/**
 * Sky gradient, then the Infantil stars, drifting clouds, and side notes.
 * Marks that would land on the highway are skipped. Reduced motion holds them still.
 */
export function drawHighwayBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  palette: StagePalette,
  roadAt: (y: number) => RoadSpan,
  topY: number,
  bottomY: number,
  time = 0,
) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, palette.skyTop);
  if (palette.skyMid) sky.addColorStop(0.55, palette.skyMid);
  sky.addColorStop(1, palette.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  if (!palette.decor) return;

  const drift = reducedMotion ? 0 : time;
  SKY_MARKS.forEach((mark, index) => {
    const placed = placeMark(mark, index, w, h, drift);
    if (!decorationClearsHud(placed.x, placed.y, w, h)) return;
    const road = roadAt(placed.y);
    if (!markClearsRoad(placed.x, placed.y, placed.pad, road.left, road.right, topY, bottomY)) return;
    paintMark(ctx, mark, placed.x, placed.y, placed.scale);
  });
}

function placeMark(mark: SkyMark, index: number, w: number, h: number, time: number) {
  let x = mark.x * w;
  let y = mark.y * h;
  let scale = 1;
  if (mark.kind === "cloud") {
    const slide = (time * 0.012 + index * 0.03) % 0.12;
    x = (mark.x < 0.5 ? 0.02 + slide : 0.8 + slide) * w;
  } else if (mark.kind === "note") {
    const cycle = (time * 0.28 + index * 0.37) % 1;
    scale = Math.sin(cycle * Math.PI);
    y = mark.y * h - (reducedMotion ? 0 : Math.sin(cycle * Math.PI * 2) * 10);
  }
  const pad = (mark.kind === "cloud" ? 16 : mark.kind === "note" ? 14 : 8) * mark.s * Math.max(scale, 0.35);
  return { x, y, pad, scale };
}

function paintMark(ctx: CanvasRenderingContext2D, mark: SkyMark, x: number, y: number, scale = 1) {
  if (scale < 0.05) return;
  ctx.save();
  const s = mark.s * (mark.kind === "note" ? scale : 1);
  if (mark.kind === "dot") {
    ctx.fillStyle = "rgba(255, 250, 220, 0.9)";
    ctx.beginPath();
    ctx.arc(x, y, 2.2 * s, 0, Math.PI * 2);
    ctx.fill();
  } else if (mark.kind === "star") {
    ctx.fillStyle = "rgba(255, 244, 186, 0.92)";
    fillStar(ctx, x, y, 7 * s);
  } else if (mark.kind === "cloud") {
    paintCloud(ctx, x, y, s);
  } else {
    const ink = ["#f472b6", "#facc15", "#38bdf8", "#c084fc"][Math.abs(Math.round(x + y)) % 4];
    ctx.fillStyle = ink;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.ellipse(x, y + 16 * s, 13 * s, 9 * s, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + 11 * s, y + 12 * s);
    ctx.lineTo(x + 11 * s, y - 22 * s);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + 11 * s, y - 16 * s);
    ctx.quadraticCurveTo(x + 22 * s, y - 20 * s, x + 18 * s, y - 6 * s);
    ctx.stroke();
  }
  ctx.restore();
}

/** One filled silhouette, so the puffs read as a single cloud instead of separate ovals. */
function paintCloud(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number) {
  ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
  ctx.beginPath();
  ctx.ellipse(x, y + 4 * scale, 34 * scale, 16 * scale, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 18 * scale, y - 8 * scale, 22 * scale, 18 * scale, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 40 * scale, y - 4 * scale, 26 * scale, 20 * scale, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 62 * scale, y + 2 * scale, 20 * scale, 15 * scale, 0, 0, Math.PI * 2);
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
