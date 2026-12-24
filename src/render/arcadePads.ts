import type { PieceId } from "../types/score";
import { hexToRgb } from "./stageLook";

export interface Point2D {
  x: number;
  y: number;
}

export type Quad2D = [Point2D, Point2D, Point2D, Point2D]; // [TL, TR, BR, BL] clockwise

export interface HighwayMetrics {
  topY: number;
  bottomY: number;
  hitT: number;
  hitY: number;
  baseW: number;
  topW: number;
  cx: number;
  perspPow: number;
  lerpX: (laneFrac: number, depthT: number) => number;
  lerpY: (depthT: number) => number;
}

export interface ArcadePadGeometry {
  pieceId: PieceId;
  shadowPath: string;
  bezelWallPath: string;
  bezelTopPath: string;
  recessPath: string;
  capBasePts: Point2D[];
  capRestH: number;
  capHullPath: string;
  capRimPath: string;
  capFacePath: string;
  capGlossPath: string;
  capCenter: Point2D;
}

export interface PadSvgRefs {
  wall: SVGPathElement | null;
  topGroup: SVGGElement | null;
  flare: SVGPathElement | null;
}

/** Mix a hex color toward white (positive amount) or black (negative amount). */
export function shadeHex(hex: string, amount: number): string {
  const rgb = hexToRgb(hex);
  const r = rgb?.r ?? 148;
  const g = rgb?.g ?? 163;
  const b = rgb?.b ?? 184;
  const target = amount >= 0 ? 255 : 0;
  const t = Math.min(1, Math.abs(amount));
  const nr = Math.round(r + (target - r) * t);
  const ng = Math.round(g + (target - g) * t);
  const nb = Math.round(b + (target - b) * t);
  return `rgb(${nr}, ${ng}, ${nb})`;
}

/** Shared perspective math so bgCanvas rails, SVG pads, and fgCanvas notes lock to 1px. */
export function getHighwayMetrics(width: number, height: number, laneCount: number): HighwayMetrics {
  const topY = height * 0.06;
  const bottomY = height * 0.85;
  const hitT = 0.90;
  const baseW = Math.min(width * 0.88, laneCount <= 4 ? width * 0.78 : width * 0.92);
  const topW = baseW * 0.34;
  const cx = width * 0.5;
  const perspPow = 1.48;

  const lerpX = (laneFrac: number, depthT: number) => {
    const persp = Math.pow(Math.max(0, depthT), perspPow);
    const curW = topW + (baseW - topW) * persp;
    return cx - curW / 2 + curW * laneFrac;
  };
  const lerpY = (depthT: number) =>
    topY + (bottomY - topY) * Math.pow(Math.max(0, depthT), perspPow);

  return {
    topY,
    bottomY,
    hitT,
    hitY: lerpY(hitT),
    baseW,
    topW,
    cx,
    perspPow,
    lerpX,
    lerpY,
  };
}

export interface HighwayTrapezoid {
  topLeft: Point2D;
  topRight: Point2D;
  bottomRight: Point2D;
  bottomLeft: Point2D;
}

/**
 * Single source of truth for the projected 3D highway trapezoid corners in stage CSS pixels.
 * Uses the exact `getHighwayMetrics` projection shared by the 3D canvas rails and SVG pads.
 */
export function getHighwayTrapezoid(width: number, height: number, laneCount: number): HighwayTrapezoid {
  const metrics = getHighwayMetrics(width, height, Math.max(1, laneCount));
  return {
    topLeft: { x: metrics.lerpX(0, 0), y: metrics.topY },
    topRight: { x: metrics.lerpX(1, 0), y: metrics.topY },
    bottomRight: { x: metrics.lerpX(1, 1), y: metrics.bottomY },
    bottomLeft: { x: metrics.lerpX(0, 1), y: metrics.bottomY },
  };
}

/** Bilinear interpolation inside a perspective trapezoid preserves true foreshortening. */
export function bilerpQuad(q: Quad2D, u: number, v: number): Point2D {
  const topX = q[0].x + (q[1].x - q[0].x) * u;
  const topY = q[0].y + (q[1].y - q[0].y) * u;
  const botX = q[3].x + (q[2].x - q[3].x) * u;
  const botY = q[3].y + (q[2].y - q[3].y) * u;
  return {
    x: topX + (botX - topX) * v,
    y: topY + (botY - topY) * v,
  };
}

export function insetQuad(q: Quad2D, uLeft: number, uRight: number, vBack: number, vFront: number): Quad2D {
  return [
    bilerpQuad(q, uLeft, vBack),
    bilerpQuad(q, 1 - uRight, vBack),
    bilerpQuad(q, 1 - uRight, 1 - vFront),
    bilerpQuad(q, uLeft, 1 - vFront),
  ];
}

export function shiftQuadY(q: Quad2D, dy: number): Quad2D {
  return [
    { x: q[0].x, y: q[0].y + dy },
    { x: q[1].x, y: q[1].y + dy },
    { x: q[2].x, y: q[2].y + dy },
    { x: q[3].x, y: q[3].y + dy },
  ];
}

/** Samples a rounded perspective trapezoid into crisp polygon points for SVG/Hull math. */
export function sampleRoundedQuad(corners: Quad2D, radius: number, segsPerCorner = 5): Point2D[] {
  const pts: Point2D[] = [];
  for (let i = 0; i < 4; i++) {
    const prev = corners[(i + 3) % 4];
    const curr = corners[i];
    const next = corners[(i + 1) % 4];

    const v1x = prev.x - curr.x;
    const v1y = prev.y - curr.y;
    const l1 = Math.hypot(v1x, v1y) || 1;

    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const l2 = Math.hypot(v2x, v2y) || 1;

    const r = Math.min(radius, l1 * 0.44, l2 * 0.44);
    const ax = curr.x + (v1x / l1) * r;
    const ay = curr.y + (v1y / l1) * r;
    const bx = curr.x + (v2x / l2) * r;
    const by = curr.y + (v2y / l2) * r;

    for (let s = 0; s <= segsPerCorner; s++) {
      const t = s / segsPerCorner;
      const inv = 1 - t;
      pts.push({
        x: inv * inv * ax + 2 * inv * t * curr.x + t * t * bx,
        y: inv * inv * ay + 2 * inv * t * curr.y + t * t * by,
      });
    }
  }
  return pts;
}

export function pointsToSvgPath(pts: Point2D[]): string {
  if (pts.length === 0) return "";
  let d = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    d += ` L${pts[i].x.toFixed(1)},${pts[i].y.toFixed(1)}`;
  }
  return `${d} Z`;
}

export function cross2D(o: Point2D, a: Point2D, b: Point2D): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

/** Andrew's monotone chain gives a gap-free exact 3D side-wall silhouette for any lane tilt. */
export function computeConvexHull(points: Point2D[]): Point2D[] {
  const pts = points.slice().sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
  if (pts.length <= 2) return pts;

  const lower: Point2D[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross2D(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }

  const upper: Point2D[] = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross2D(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }

  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

export function buildArcadePadGeometry(
  metrics: HighwayMetrics,
  pieceId: PieceId,
  laneIdx: number,
  laneCount: number,
): ArcadePadGeometry {
  const f0 = laneIdx / laneCount;
  const f1 = (laneIdx + 1) / laneCount;

  // Slim rectangular footprint centered cleanly on hitY
  const depthSpan = laneCount <= 4 ? 0.044 : laneCount <= 6 ? 0.038 : 0.033;
  const padCenterT = Math.min(0.935, metrics.hitT + 0.014);
  const tFront = Math.min(0.985, padCenterT + depthSpan * 0.5);
  const tBack = Math.max(0.24, tFront - depthSpan);

  // Wider horizontal span relative to depth for a crisp rectangular drum pad
  const laneFrontW = Math.max(24, metrics.lerpX(f1, tFront) - metrics.lerpX(f0, tFront));
  const maxPadFrontW = laneCount <= 4 ? 96 : 78;
  const desiredPadFrontW = Math.min(laneFrontW * (laneCount <= 4 ? 0.72 : 0.82), maxPadFrontW);
  const uInset = Math.min(0.4, Math.max(0.09, (1 - desiredPadFrontW / laneFrontW) * 0.5));
  const uf0 = f0 + (f1 - f0) * uInset;
  const uf1 = f1 - (f1 - f0) * uInset;

  const bezelBaseQuad: Quad2D = [
    { x: metrics.lerpX(uf0, tBack), y: metrics.lerpY(tBack) },
    { x: metrics.lerpX(uf1, tBack), y: metrics.lerpY(tBack) },
    { x: metrics.lerpX(uf1, tFront), y: metrics.lerpY(tFront) },
    { x: metrics.lerpX(uf0, tFront), y: metrics.lerpY(tFront) },
  ];

  const padFrontW = Math.max(20, bezelBaseQuad[2].x - bezelBaseQuad[3].x);
  // Low, sleek outer base relative to the raised keycap
  const bezelH = Math.max(2.0, Math.min(3.5, padFrontW * 0.042));
  const capRestH = Math.max(3.6, Math.min(6.0, padFrontW * 0.078));
  const bezelRadius = Math.max(4.5, Math.min(10.5, padFrontW * 0.16));
  const capRadius = bezelRadius * 0.84;

  const bezelBasePts = sampleRoundedQuad(bezelBaseQuad, bezelRadius, 5);
  const bezelTopQuad = shiftQuadY(bezelBaseQuad, -bezelH);
  const bezelTopPts = sampleRoundedQuad(bezelTopQuad, bezelRadius, 5);
  const shadowPts = sampleRoundedQuad(shiftQuadY(bezelBaseQuad, 2.0), bezelRadius, 4);

  // Tight groove collar keeping the outer rim slim around the button
  const recessQuad = shiftQuadY(insetQuad(bezelBaseQuad, 0.042, 0.042, 0.075, 0.08), -bezelH);
  const recessPts = sampleRoundedQuad(recessQuad, capRadius * 1.03, 4);

  // Tier 2: Raised inner rectangular keycap sitting snugly inside the slim collar
  const capBaseQuad = shiftQuadY(insetQuad(bezelBaseQuad, 0.068, 0.068, 0.105, 0.11), -bezelH);
  const capBasePts = sampleRoundedQuad(capBaseQuad, capRadius, 5);
  const capTopQuad = shiftQuadY(capBaseQuad, -capRestH);
  const capTopPts = sampleRoundedQuad(capTopQuad, capRadius, 5);

  // Inset soft glowing cushion face + upper specular gloss strip
  const capFaceQuad = insetQuad(capTopQuad, 0.075, 0.075, 0.11, 0.12);
  const capFacePts = sampleRoundedQuad(capFaceQuad, capRadius * 0.76, 4);
  const capGlossQuad = insetQuad(capFaceQuad, 0.14, 0.14, 0.09, 0.66);
  const capGlossPts = sampleRoundedQuad(capGlossQuad, Math.max(1.5, capRadius * 0.42), 3);

  const capCenter: Point2D = {
    x: (capTopQuad[0].x + capTopQuad[1].x + capTopQuad[2].x + capTopQuad[3].x) * 0.25,
    y: (capTopQuad[0].y + capTopQuad[1].y + capTopQuad[2].y + capTopQuad[3].y) * 0.25,
  };

  return {
    pieceId,
    shadowPath: pointsToSvgPath(shadowPts),
    bezelWallPath: pointsToSvgPath(computeConvexHull(bezelBasePts.concat(bezelTopPts))),
    bezelTopPath: pointsToSvgPath(bezelTopPts),
    recessPath: pointsToSvgPath(recessPts),
    capBasePts,
    capRestH,
    capHullPath: pointsToSvgPath(computeConvexHull(capBasePts.concat(capTopPts))),
    capRimPath: pointsToSvgPath(capTopPts),
    capFacePath: pointsToSvgPath(capFacePts),
    capGlossPath: pointsToSvgPath(capGlossPts),
    capCenter,
  };
}

/** Latest strike timestamp for a lane, folding open/pedal hi-hat onto closed hi-hat. */
export function laneHitTime(
  hitTimes: Partial<Record<PieceId, number>>,
  pieceId: PieceId,
): number {
  const own = hitTimes[pieceId] ?? 0;
  if (pieceId !== "hihat_closed") return own;
  return Math.max(own, hitTimes.hihat_open ?? 0, hitTimes.hihat_pedal ?? 0);
}

/**
 * 60fps SVG pad depression via direct DOM attribute writes (zero React re-renders).
 */
export function animateArcadePads(
  nowMs: number,
  geometries: readonly ArcadePadGeometry[],
  padRefsMap: Partial<Record<PieceId, PadSvgRefs>>,
  pressedState: Partial<Record<PieceId, boolean>>,
  hitTimes: Partial<Record<PieceId, number>>,
) {
  const pressDurMs = 155;
  for (const g of geometries) {
    const pid = g.pieceId;
    const refs = padRefsMap[pid];
    if (!refs || !refs.wall || !refs.topGroup || !refs.flare) continue;

    const hitTime = laneHitTime(hitTimes, pid);
    const elapsed = nowMs - hitTime;

    if (hitTime > 0 && elapsed >= 0 && elapsed < pressDurMs) {
      const p = elapsed / pressDurMs;
      const depress = p < 0.18 ? p / 0.18 : Math.pow(1 - (p - 0.18) / 0.82, 1.6);
      const dropPx = depress * Math.max(1.8, g.capRestH - 1.5);
      const curH = Math.max(1.2, g.capRestH - dropPx);
      const shiftedTopPts = g.capBasePts.map((pt) => ({ x: pt.x, y: pt.y - curH }));

      refs.topGroup.setAttribute("transform", `translate(0, ${dropPx.toFixed(2)})`);
      refs.wall.setAttribute("d", pointsToSvgPath(computeConvexHull(g.capBasePts.concat(shiftedTopPts))));
      refs.flare.setAttribute("opacity", (depress * 0.82).toFixed(2));
      pressedState[pid] = true;
    } else if (pressedState[pid]) {
      refs.topGroup.setAttribute("transform", "translate(0, 0)");
      refs.wall.setAttribute("d", g.capHullPath);
      refs.flare.setAttribute("opacity", "0");
      pressedState[pid] = false;
    }
  }
}
