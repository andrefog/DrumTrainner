import { PIECES } from "../pieces/mapping";
import type { PieceId, RuntimeNote } from "../types/score";
import { drawStyledNote } from "./glyphs";
import { chimbalLane } from "./laneLayout";
import { drawHatAccent, drawPieceShape } from "./noteShape";
import { drawDrumPieceIcon, noteIconSize } from "./pieceIconImage";
import { roundRect } from "./helpers";
import { drawGlowPad } from "./notePad";
import { DISABLED_NOTE_ALPHA, isDimmed, type Paint } from "./paint";
import { INFANTIL_BED_DROP, highwayFrame, trackPad, type Point } from "./highwayFrame";
import { drawHighwayBackdrop, prefersReducedMotion } from "./skyDecor";
import { darkenHex, mixHex, rgba, stagePalette, type StagePalette } from "./stageLook";

/** Rock Band–style highway. Drawing only — the clock stays in AudioContext. */
export function drawRockBand(paint: Paint) {
  const { ctx, w, h, beat, clock, judge, loop } = paint;
  ctx.clearRect(0, 0, w, h);

  const lanes = paint.lanes;
  const count = lanes.length;
  const palette = stagePalette(paint.theme);
  const frame = highwayFrame(w, h, count, palette.decor ? INFANTIL_BED_DROP : 20);
  const { topY, hitY, bedBottom, xAt } = frame;

  if (!paint.stageSky) {
    drawHighwayBackdrop(
      ctx,
      w,
      h,
      palette,
      (y) => ({ left: xAt(y, 0), right: xAt(y, 1) }),
      topY,
      bedBottom,
      clock.now(),
    );
  }

  if (palette.roadVeil) {
    ctx.beginPath();
    ctx.moveTo(xAt(topY, 0), topY);
    ctx.lineTo(xAt(topY, 1), topY);
    ctx.lineTo(xAt(bedBottom, 1), bedBottom);
    ctx.lineTo(xAt(bedBottom, 0), bedBottom);
    ctx.closePath();
    ctx.fillStyle = palette.roadVeil;
    ctx.fill();
  }

  if (count > 0) {
    for (let lane = 0; lane < count; lane++) {
      const id = lanes[lane];
      const dim = isDimmed(paint.enabled, id);
      ctx.beginPath();
      ctx.moveTo(xAt(topY, lane / count), topY);
      ctx.lineTo(xAt(topY, (lane + 1) / count), topY);
      ctx.lineTo(xAt(bedBottom, (lane + 1) / count), bedBottom);
      ctx.lineTo(xAt(bedBottom, lane / count), bedBottom);
      ctx.closePath();
      const wash = ctx.createLinearGradient(0, topY, 0, bedBottom);
      const body = dim ? mixHex(paint.colors[id], palette.dimToward, 0.45) : paint.colors[id];
      const washAlpha = dim ? palette.dimLaneAlpha : palette.laneAlpha;
      wash.addColorStop(0, rgba(body, washAlpha * 0.22));
      wash.addColorStop(0.46, rgba(body, washAlpha));
      wash.addColorStop(1, rgba(body, washAlpha));
      ctx.fillStyle = wash;
      ctx.fill();
      if (palette.decor && !dim) {
        twinkleLane(ctx, xAt, topY, bedBottom, lane, count, clock.now());
      }
    }

    ctx.lineWidth = 1.25;
    for (let i = 0; i <= count; i++) {
      ctx.beginPath();
      ctx.strokeStyle = palette.grid;
      ctx.moveTo(xAt(topY, i / count), topY);
      ctx.lineTo(xAt(bedBottom, i / count), bedBottom);
      ctx.stroke();
    }
  }

  const vis = paint.visibleBeats;
  const beatStart = Math.floor(beat);
  for (let b = beatStart; b <= beatStart + vis + 1; b++) {
    const y = yForBeat(beat, b, topY, hitY, vis);
    if (y < topY || y > bedBottom) continue;
    const isBar = b % clock.beatsPerBar === 0;
    ctx.strokeStyle = isBar ? palette.barLine : palette.grid;
    ctx.beginPath();
    ctx.moveTo(xAt(y, 0), y);
    ctx.lineTo(xAt(y, 1), y);
    ctx.stroke();
  }

  if (count === 0) return;

  if (!paint.stageSky) fadeHorizon(ctx, w, topY, hitY, palette);
  if (palette.decor) drawHighwayCurbs(ctx, xAt, topY, bedBottom, w);

  for (let lane = 0; lane < count; lane++) {
    const id = lanes[lane];
    const x0 = xAt(hitY, lane / count);
    const x1 = xAt(hitY, (lane + 1) / count);
    const rw = x1 - x0;
    const pulse = id === "kick"
      ? judge.kickFlash
      : Math.max(
          judge.pieceFlash[id] ?? 0,
          id === "hihat_closed" ? Math.max(judge.pieceFlash.hihat_open ?? 0, judge.pieceFlash.hihat_pedal ?? 0) : 0,
        );
    const dim = isDimmed(paint.enabled, id);
    const color = dim ? mixHex(paint.colors[id], palette.dimToward, 0.35) : paint.colors[id];
    if (palette.decor) drawTrackPad(ctx, frame, lane, count, color, dim, pulse);
    else {
      const key = arcadeKeySize(rw);
      drawArcadeKey(ctx, x0 + (rw - key.width) / 2, hitY - key.height / 2, key.width, key.height, color, dim, pulse);
    }
  }

  // Notes stay in front of the pads, including while they overlap the hit line.
  const slot = new Map<PieceId, number>();
  lanes.forEach((id, index) => slot.set(id, index));
  for (const note of loop.active) {
    const laneId = chimbalLane(note.piece);
    if (note.hit || !slot.has(laneId)) continue;
    const y = yForBeat(beat, note.beat, topY, hitY, vis);
    if (y < topY - 20 || y > bedBottom + 20) continue;
    drawNote(paint, note, y, xAt, hitY, slot.get(laneId) ?? 0, count);
  }
}

/**
 * Raised street curb on both outer edges of the highway. A lighter lavender
 * top face sits inside a darker purple outer wall, and both follow the
 * perspective from the horizon down to the hit pads.
 */
function drawHighwayCurbs(
  ctx: CanvasRenderingContext2D,
  xAt: (y: number, t: number) => number,
  topY: number,
  hitY: number,
  width: number,
) {
  const steps = 26;
  const yAt = (i: number) => topY + ((hitY - topY) * i) / steps;
  const edgeAt = (side: number, i: number) => (side < 0 ? xAt(yAt(i), 0) : xAt(yAt(i), 1));
  const thickAt = (side: number, i: number) => {
    const edge = edgeAt(side, i);
    const room = Math.max(8, (side < 0 ? edge : width - edge) - 2);
    return Math.min(12 + 28 * (i / steps), room);
  };

  for (const side of [-1, 1] as const) {
    const outerAt = (i: number) => edgeAt(side, i) + side * thickAt(side, i);
    const crownAt = (i: number) => edgeAt(side, i) + side * thickAt(side, i) * 0.58;

    ctx.beginPath();
    ctx.moveTo(outerAt(0), yAt(0));
    for (let i = 1; i <= steps; i++) ctx.lineTo(outerAt(i), yAt(i));
    for (let i = steps; i >= 0; i--) ctx.lineTo(edgeAt(side, i), yAt(i));
    ctx.closePath();
    const wall = ctx.createLinearGradient(0, topY, 0, hitY);
    wall.addColorStop(0, "rgba(109, 40, 217, 0.45)");
    wall.addColorStop(0.28, "rgba(91, 33, 182, 0.92)");
    wall.addColorStop(1, "#5b21b6");
    ctx.fillStyle = wall;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(crownAt(0), yAt(0));
    for (let i = 1; i <= steps; i++) ctx.lineTo(crownAt(i), yAt(i));
    for (let i = steps; i >= 0; i--) ctx.lineTo(edgeAt(side, i), yAt(i));
    ctx.closePath();
    const crown = ctx.createLinearGradient(0, topY, 0, hitY);
    crown.addColorStop(0, "rgba(237, 233, 254, 0.55)");
    crown.addColorStop(0.22, "#ddd6fe");
    crown.addColorStop(1, "#c4b5fd");
    ctx.fillStyle = crown;
    ctx.fill();
  }
}

/** Paint the sky back over the lane tops so the highway rises instead of ending in a hard cut. */
function fadeHorizon(ctx: CanvasRenderingContext2D, w: number, topY: number, hitY: number, palette: StagePalette) {
  const reach = topY + (hitY - topY) * 0.32;
  const mid = palette.skyMid ?? palette.skyTop;
  ctx.save();
  const fade = ctx.createLinearGradient(0, 0, 0, reach);
  fade.addColorStop(0, palette.skyTop);
  fade.addColorStop(0.5, rgba(mid, 0.45));
  fade.addColorStop(1, rgba(mid, 0));
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, w, reach);
  ctx.restore();
}

/** Small stars sitting on an Infantil lane. */
function twinkleLane(
  ctx: CanvasRenderingContext2D,
  xAt: (y: number, laneFrac: number) => number,
  topY: number,
  bottomY: number,
  lane: number,
  count: number,
  time: number,
) {
  const still = prefersReducedMotion();
  ctx.save();
  for (let i = 0; i < 3; i++) {
    const along = 0.18 + i * 0.22;
    const y = topY + (bottomY - topY) * along;
    const side = i % 2 === 0 ? 0.28 : 0.72;
    const x = xAt(y, (lane + side) / count);
    const phase = still ? 0.65 : 0.5 + 0.5 * Math.sin(time * (1.1 + i * 0.37) + lane * 1.7 + i);
    ctx.globalAlpha = 0.55 + phase * 0.45;
    ctx.fillStyle = "#fff6c2";
    const r = 9 + phase * 5;
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r * 0.35, y - r * 0.35);
    ctx.lineTo(x + r, y);
    ctx.lineTo(x + r * 0.35, y + r * 0.35);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r * 0.35, y + r * 0.35);
    ctx.lineTo(x - r, y);
    ctx.lineTo(x - r * 0.35, y - r * 0.35);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** Infantil key lying on the lane. The sides follow that lane's perspective. */
function drawTrackPad(
  ctx: CanvasRenderingContext2D,
  frame: ReturnType<typeof highwayFrame>,
  lane: number,
  count: number,
  color: string,
  dim: boolean,
  pulse: number,
) {
  const pad = trackPad(frame, lane, count, pulse);
  const faceH = Math.max(12, pad.nearY - pad.farY);
  const radius = Math.min(18, faceH * 0.42);
  ctx.save();
  ctx.globalAlpha = dim ? 0.42 : 1;
  traceRoundedPolygon(ctx, [pad.nearLeft, pad.nearRight, pad.lipRight, pad.lipLeft], radius * 0.65);
  ctx.fillStyle = darkenHex(color, 0.46);
  ctx.fill();

  traceRoundedPolygon(ctx, [pad.farLeft, pad.farRight, pad.nearRight, pad.nearLeft], radius);
  const face = ctx.createLinearGradient(0, pad.farY, 0, pad.nearY);
  face.addColorStop(0, mixHex(color, "#ffffff", dim ? 0.18 : 0.48));
  face.addColorStop(0.38, color);
  face.addColorStop(1, darkenHex(color, 0.16));
  ctx.fillStyle = face;
  ctx.fill();

  ctx.fillStyle = "rgba(255,255,255,0.55)";
  const glossX = pad.farLeft.x + (pad.farRight.x - pad.farLeft.x) * 0.32;
  const glossY = pad.farY + (pad.nearY - pad.farY) * 0.38;
  ctx.beginPath();
  ctx.ellipse(glossX, glossY, 7, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function traceRoundedPolygon(ctx: CanvasRenderingContext2D, points: Point[], radius: number) {
  const count = points.length;
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const prev = points[(i - 1 + count) % count]!;
    const curr = points[i]!;
    const next = points[(i + 1) % count]!;
    const inX = curr.x - prev.x;
    const inY = curr.y - prev.y;
    const outX = next.x - curr.x;
    const outY = next.y - curr.y;
    const inLen = Math.hypot(inX, inY) || 1;
    const outLen = Math.hypot(outX, outY) || 1;
    const reach = Math.min(radius, inLen / 2, outLen / 2);
    const startX = curr.x - (inX / inLen) * reach;
    const startY = curr.y - (inY / inLen) * reach;
    const endX = curr.x + (outX / outLen) * reach;
    const endY = curr.y + (outY / outLen) * reach;
    if (i === 0) ctx.moveTo(startX, startY);
    else ctx.lineTo(startX, startY);
    ctx.quadraticCurveTo(curr.x, curr.y, endX, endY);
  }
  ctx.closePath();
}

/**
 * Square hit key for Claro and Escuro. A wide lane only centers it.
 * A narrow lane shrinks it so it still fits.
 */
function arcadeKeySize(laneWidth: number): { width: number; height: number } {
  const height = Math.min(52, Math.max(34, laneWidth * 0.55));
  const width = Math.min(laneWidth * 0.7, height * 1.05);
  return { width, height };
}

/**
 * Arcade key on the hit line. The face stays centered on `y` so notes still meet it.
 * A hit sinks the face onto the darker base, then the flash decay lifts it back.
 */
function drawArcadeKey(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  dim: boolean,
  pulse: number,
) {
  const radius = Math.min(14, h * 0.28, w * 0.22);
  const depth = Math.max(10, h * 0.34);
  const sink = pulse * depth;
  const faceY = y + sink;
  ctx.save();
  ctx.shadowBlur = 0;
  ctx.globalAlpha = dim ? 0.42 : 1;
  ctx.fillStyle = darkenHex(color, 0.48);
  roundRect(ctx, x, y + depth, w, h, radius);
  ctx.fill();

  const face = ctx.createLinearGradient(0, faceY, 0, faceY + h);
  face.addColorStop(0, mixHex(color, "#ffffff", dim ? 0.12 : 0.5));
  face.addColorStop(0.45, color);
  face.addColorStop(1, darkenHex(color, 0.18));
  ctx.fillStyle = face;
  if (!dim) {
    ctx.shadowColor = color;
    ctx.shadowBlur = 12 + pulse * 4;
  }
  roundRect(ctx, x, faceY, w, h, radius);
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.beginPath();
  ctx.ellipse(x + w * 0.32, faceY + h * 0.28, Math.max(3, w * 0.08), Math.max(2, h * 0.12), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function yForBeat(nowBeat: number, noteBeat: number, topY: number, hitY: number, vis: number) {
  const ahead = noteBeat - nowBeat;
  const t = 1 - ahead / vis;
  return topY + t * (hitY - topY);
}

function drawNote(
  paint: Paint,
  note: RuntimeNote,
  y: number,
  xAt: (y: number, laneFrac: number) => number,
  hitY: number,
  index: number,
  count: number,
) {
  const piece = PIECES[note.piece];
  if (!piece) return;
  const ctx = paint.ctx;
  const palette = stagePalette(paint.theme);
  const scale = 0.72 + 0.28 * Math.max(0, Math.min(1, (y - 40) / (hitY - 40)));
  const x0 = xAt(y, index / count);
  const x1 = xAt(y, (index + 1) / count);
  const cx = (x0 + x1) / 2;
  const laneW = Math.max(12, x1 - x0);
  const dimmed = note.ignored || isDimmed(paint.enabled, note.piece);
  const missed = Boolean(note.missed) && !dimmed;
  const color = dimmed ? mixHex(paint.colors[note.piece], palette.dimToward, 0.25) : paint.colors[note.piece];
  const padW = Math.min(laneW * 0.74, 48 * scale);
  const padH = Math.max(10, Math.min(22, 16 * scale));
  ctx.save();
  if (dimmed) ctx.globalAlpha = DISABLED_NOTE_ALPHA;
  else if (missed) ctx.globalAlpha = 0.4;
  if (paint.noteStyle === "shapes") {
    const shape = Math.min(52, laneW * 0.62) * scale;
    drawPieceShape(ctx, piece.kind, cx, y, shape, laneW, color);
  } else {
    drawGlowPad(ctx, cx, y, padW, padH, color, !dimmed && !missed);
    if (paint.noteStyle === "instruments") {
      const mark = noteIconSize(padW, padH * 1.6, laneW * 0.72);
      drawDrumPieceIcon(ctx, note.piece === "hihat_pedal" ? "hihat_closed" : note.piece, color, cx, y, mark);
    } else {
      drawStyledNote(ctx, piece, cx, y, Math.min(padH * 0.92, padW * 0.62), "notation", "#fffaf3");
    }
    if (note.piece === "hihat_open" || note.piece === "hihat_pedal") drawHatAccent(ctx, note.piece, cx, y, padW, padH);
  }
  if (missed) {
    ctx.strokeStyle = "rgba(80, 24, 36, 0.8)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 8, y - 8);
    ctx.lineTo(cx + 8, y + 8);
    ctx.moveTo(cx + 8, y - 8);
    ctx.lineTo(cx - 8, y + 8);
    ctx.stroke();
  }
  ctx.restore();
}
