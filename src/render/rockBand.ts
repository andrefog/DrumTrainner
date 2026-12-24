import { PIECES } from "../pieces/mapping";
import { themeHasAnimations } from "../theme/themes";
import type { PieceId, RuntimeNote } from "../types/score";
import {
  buildArcadePadGeometry,
  getHighwayMetrics,
  shadeHex,
  type HighwayMetrics,
  type Point2D,
} from "./arcadePads";
import { HighwaySurfaceCache } from "./highwayCache";
import { drawStyledNote } from "./glyphs";
import { drawHandBadge } from "./handBadge";
import { chimbalLane } from "./laneLayout";
import { drawHatAccent, drawPieceShape } from "./noteShape";
import { drawDrumPieceIcon, noteIconSize } from "./pieceIconImage";
import { drawMissedCross, missedRunoff3D } from "./missedNote";
import { drawGlowPad } from "./notePad";
import { DISABLED_NOTE_ALPHA, isDimmed, type Paint } from "./paint";
import { drawHighwayBackdrop } from "./skyDecor";
import { mixHex, stagePalette } from "./stageLook";

const surfaceCache = new HighwaySurfaceCache();
const seenStampKeys = new Set<string>();
const laneSlots = new Map<PieceId, number>();
const hitPadCenters = new Map<PieceId, Point2D>();

/**
 * Rock Band–style 3D highway.
 * Layer 1 (paint.ctx / bgCtx): cached highway surface, beat lines, residual floor magic.
 * Layer 2 (PerspectiveArcadePadsSvg in React): pure SVG double-tier 3D arcade pads.
 * Layer 3 (paint.fgCtx / fgCtx): falling notes (Instruments / Shapes / Notation) + impact spark bursts.
 */
export function drawRockBand(paint: Paint) {
  const { ctx: bgCtx, fgCtx, w, h, beat, dt, nowMs, playing, noteParticles, themeAnimations, streakGlow, rockActive, clock, judge, loop, magic } = paint;
  bgCtx.clearRect(0, 0, w, h);

  const lanes = paint.lanes;
  const count = lanes.length;
  const palette = stagePalette(paint.theme);
  const isInfantil = paint.experienceMode === "kids";
  const metrics = getHighwayMetrics(w, h, Math.max(1, count));
  const { topY, bottomY, hitT, lerpX, lerpY } = metrics;
  const spanY = Math.max(1, bottomY - topY);

  const wakeAlpha = noteParticles ? (magic.syncLayout(`3d:${w}x${h}:${lanes.join(",")}`), magic.stepWake(playing, dt)) : 0;
  const tSec = nowMs * 0.001;
  seenStampKeys.clear();

  if (!paint.stageSky) {
    drawHighwayBackdrop(
      bgCtx,
      w,
      h,
      themeAnimations && themeHasAnimations(paint.theme) ? { ...palette, decor: true } : { ...palette, decor: false },
      (y) => {
        const persp = Math.max(0, Math.min(1, (y - topY) / spanY));
        const curW = metrics.topW + (metrics.baseW - metrics.topW) * persp;
        return { left: metrics.cx - curW / 2, right: metrics.cx + curW / 2 };
      },
      topY,
      bottomY,
      clock.now(),
    );
  }

  if (count === 0) return;

  // 1-3 + 5. Blit cached static highway surface (trapezoid, lane washes, rails, hit line, front edge)
  surfaceCache.draw(bgCtx, w, h, metrics, lanes, paint.colors, paint.enabled, paint.theme);

  // Guitar Hero-style pulsing energy aura when in Rock streak state
  if (streakGlow && rockActive) {
    drawRockStreakAura3D(bgCtx, metrics, tSec);
  }

  // 4. Scrolling horizontal beat lines (stay strictly inside the track)
  bgCtx.save();
  const vis = paint.visibleBeats;
  const firstBeat = Math.floor(beat);
  for (let b = firstBeat; b <= firstBeat + Math.ceil(vis) + 1; b++) {
    const ahead = b - beat;
    if (ahead < -vis * 0.25 || ahead > vis) continue;
    const dT = (1 - ahead / vis) * hitT;
    if (dT < 0.05 || dT > 1) continue;
    const y = lerpY(dT);
    const isBar = b % clock.beatsPerBar === 0;
    bgCtx.beginPath();
    bgCtx.moveTo(lerpX(0, dT), y);
    bgCtx.lineTo(lerpX(1, dT), y);
    bgCtx.strokeStyle = isBar
      ? isInfantil ? "rgba(255,255,255,0.46)" : "rgba(255,255,255,0.34)"
      : isInfantil ? "rgba(255,255,255,0.2)" : "rgba(255,255,255,0.12)";
    bgCtx.lineWidth = isBar ? 2.1 : 1.05;
    bgCtx.stroke();
  }
  bgCtx.restore();

  // 6. Collect visible notes with shared perspective coordinates
  laneSlots.clear();
  for (let i = 0; i < count; i++) laneSlots.set(lanes[i], i);

  const visible3D: {
    note: RuntimeNote;
    laneIdx: number;
    beatsAhead: number;
    depthT: number;
    nx: number;
    ny: number;
    noteSize: number;
    dimmed: boolean;
    missed: boolean;
    runoffAlpha: number;
  }[] = [];

  for (const note of loop.active) {
    const laneId = chimbalLane(note.piece);
    const laneIdx = laneSlots.get(laneId);
    if (note.hit || laneIdx == null) continue;
    const beatsAhead = note.beat - beat;
    if (beatsAhead > vis) continue;
    const depthT = (1 - beatsAhead / vis) * hitT;
    const dimmed = Boolean(note.ignored) || hatDimmed(paint.enabled, note.piece);
    const missed = Boolean(note.missed) && !dimmed;
    const runoff = missedRunoff3D(depthT, missed, dimmed);
    if (!runoff.visible) continue;
    const persp = Math.pow(depthT, metrics.perspPow);
    const nx = lerpX((laneIdx + 0.5) / count, depthT);
    const ny = lerpY(depthT);
    const baseSize = count <= 4 ? 19 : 14;
    const noteSize = baseSize * (0.44 + persp * 0.78);
    visible3D.push({ note, laneIdx, beatsAhead, depthT, nx, ny, noteSize, dimmed, missed, runoffAlpha: runoff.alpha });
  }

  // 7. Stamp stationary residual stars + soft light pool directly onto bgCtx (under pads & notes)
  if (noteParticles) {
    bgCtx.save();
    for (const item of visible3D) {
      if (item.dimmed || item.missed || item.beatsAhead < 0) continue;
      magic.note3D(bgCtx, {
        key: `${item.note.id}-${item.note.piece}`,
        noteBeat: item.note.beat,
        beatsAhead: item.beatsAhead,
        visibleBeats: vis,
        depthT: item.depthT,
        laneIdx: item.laneIdx,
        laneCount: count,
        nx: item.nx,
        ny: item.ny,
        noteSize: item.noteSize,
        noteColor: paint.colors[item.note.piece],
        metrics,
        isInfantil,
        playingNow: playing,
        wakeAlpha,
        tSec,
        seenStampKeys,
      });
    }
    bgCtx.restore();

    magic.ageAndDrawFloor(bgCtx, dt, tSec, isInfantil, playing, seenStampKeys);
  }

  // Fallback canvas pads only when pure SVG layer isn't mounted (e.g. LessonPlayer)
  if (!paint.hasSvgPads) {
    drawFallbackCanvasPads(bgCtx, metrics, lanes, paint, isInfantil);
  }

  // 8. Layer 3 (fgCtx): Falling notes on top of SVG pads
  for (const item of visible3D) {
    drawNote3D(
      paint,
      item.note,
      item.depthT,
      item.nx,
      item.ny,
      item.laneIdx,
      count,
      metrics,
      item.dimmed,
      item.missed,
      item.runoffAlpha,
      palette.dimToward,
    );
  }

  // 9. Impact spark bursts on fgCtx over both SVG pads and notes
  if (noteParticles) {
    hitPadCenters.clear();
    const padCenterT = Math.min(0.935, hitT + 0.014);
    const cy = lerpY(padCenterT) - 5;
    for (let i = 0; i < count; i++) {
      hitPadCenters.set(lanes[i], { x: lerpX((i + 0.5) / count, padCenterT), y: cy });
    }
    magic.syncHitBursts(judge.hitTimes, lanes, hitPadCenters, paint.colors, paint.enabled, isInfantil);
    magic.ageAndDrawParticles(fgCtx, dt);
  }
}

function hatDimmed(enabled: Paint["enabled"], piece: PieceId): boolean {
  if (isDimmed(enabled, piece)) return true;
  return (piece === "hihat_open" || piece === "hihat_pedal") && isDimmed(enabled, "hihat_closed");
}

function drawNote3D(
  paint: Paint,
  note: RuntimeNote,
  depthT: number,
  cx: number,
  y: number,
  index: number,
  count: number,
  metrics: HighwayMetrics,
  dimmed: boolean,
  missed: boolean,
  runoffAlpha: number,
  dimToward: string,
) {
  const piece = PIECES[note.piece];
  if (!piece) return;
  const ctx = paint.fgCtx;
  const persp = Math.pow(Math.max(0, depthT), metrics.perspPow);
  const scale = 0.62 + 0.42 * Math.max(0, Math.min(1.16, persp));
  const x0 = metrics.lerpX(index / count, depthT);
  const x1 = metrics.lerpX((index + 1) / count, depthT);
  const laneW = Math.max(12, x1 - x0);
  const color = dimmed ? mixHex(paint.colors[note.piece], dimToward, 0.25) : paint.colors[note.piece];
  const padW = Math.min(laneW * 0.74, 48 * scale);
  const padH = Math.max(10, Math.min(22, 16 * scale));
  const shapeSize = Math.min(52, laneW * 0.62) * scale;

  ctx.save();
  if (dimmed) ctx.globalAlpha = DISABLED_NOTE_ALPHA * runoffAlpha;
  else if (missed) ctx.globalAlpha = 0.86 * runoffAlpha;
  else ctx.globalAlpha = runoffAlpha;

  if (paint.noteStyle === "shapes") {
    drawPieceShape(ctx, piece.kind, cx, y, shapeSize, laneW, color);
  } else {
    drawGlowPad(ctx, cx, y, padW, padH, color, !dimmed && !missed);
    if (paint.noteStyle === "instruments") {
      const mark = noteIconSize(padW, padH * 1.6, laneW * 0.72);
      drawDrumPieceIcon(ctx, note.piece === "hihat_pedal" ? "hihat_closed" : note.piece, color, cx, y, mark);
    } else {
      drawStyledNote(ctx, piece, cx, y, Math.min(padH * 0.92, padW * 0.62), "notation", "#fffaf3");
    }
    if (note.piece === "hihat_open" || note.piece === "hihat_pedal") {
      drawHatAccent(ctx, note.piece, cx, y, padW, padH);
    }
  }
  ctx.restore();

  if (paint.showSticking) {
    const resolvedHand = note.hand ?? (paint.autoSticking ? note.autoHand : undefined);
    const isAuto = note.hand == null && paint.autoSticking && note.autoHand != null;
    if (resolvedHand) {
      const badgeSize = Math.min(20, Math.max(0, Math.round(17 * scale)));
      const anchorHalfW = paint.noteStyle === "shapes" ? shapeSize * 0.42 : padW * 0.46;
      const anchorHalfH = paint.noteStyle === "shapes" ? shapeSize * 0.36 : padH * 0.56;
      const badgeAlpha = dimmed ? DISABLED_NOTE_ALPHA * runoffAlpha : missed ? 0.86 * runoffAlpha : runoffAlpha;
      drawHandBadge(ctx, {
        piece: note.piece,
        hand: resolvedHand,
        isAuto,
        x: cx - anchorHalfW,
        y: y - anchorHalfH,
        size: badgeSize,
        universal: paint.useUniversalStickingNotation,
        leftHanded: paint.leftHanded,
        locale: paint.locale,
        isInfantil: paint.themeDef.category === "kids",
        alpha: badgeAlpha,
      });
    }
  }

  if (missed) {
    const frameW = paint.noteStyle === "shapes"
      ? piece.kind === "kick"
        ? Math.max(Math.max(10, shapeSize * 0.4) * 2.1, Math.min(laneW * 0.62, shapeSize * 1.7))
        : Math.max(14, shapeSize * 0.84)
      : padW;
    const frameH = paint.noteStyle === "shapes"
      ? piece.kind === "kick"
        ? Math.max(10, shapeSize * 0.4)
        : Math.max(14, shapeSize * 0.84)
      : padH;
    drawMissedCross(ctx, cx, y, frameW, frameH, runoffAlpha);
  }
}

/** Guitar Hero-style pulsing golden/cyan energy aura around the 3D highway during Rock streak. */
function drawRockStreakAura3D(ctx: CanvasRenderingContext2D, metrics: HighwayMetrics, tSec: number) {
  const pulse = 0.55 + 0.45 * Math.sin(tSec * 6.4);
  const { topY, bottomY, hitT, lerpX, lerpY } = metrics;
  const tlX = lerpX(0, 0);
  const trX = lerpX(1, 0);
  const blX = lerpX(0, 1);
  const brX = lerpX(1, 1);
  const hitY = lerpY(hitT);
  const hitL = lerpX(0, hitT);
  const hitR = lerpX(1, hitT);

  ctx.save();
  // Soft inner energy wash over the highway bed
  ctx.beginPath();
  ctx.moveTo(tlX, topY);
  ctx.lineTo(trX, topY);
  ctx.lineTo(brX, bottomY);
  ctx.lineTo(blX, bottomY);
  ctx.closePath();
  const wash = ctx.createLinearGradient(0, topY, 0, bottomY);
  wash.addColorStop(0, `rgba(56, 189, 248, ${(0.08 + pulse * 0.08).toFixed(3)})`);
  wash.addColorStop(0.55, `rgba(250, 204, 21, ${(0.1 + pulse * 0.1).toFixed(3)})`);
  wash.addColorStop(1, `rgba(249, 115, 22, ${(0.14 + pulse * 0.12).toFixed(3)})`);
  ctx.fillStyle = wash;
  ctx.fill();

  // Pulsing outer neon rails
  ctx.shadowColor = "rgba(250, 204, 21, 0.92)";
  ctx.shadowBlur = 14 + pulse * 14;
  ctx.strokeStyle = `rgba(253, 224, 71, ${(0.62 + pulse * 0.34).toFixed(3)})`;
  ctx.lineWidth = 4.2 + pulse * 2.2;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(tlX, topY);
  ctx.lineTo(blX, bottomY);
  ctx.moveTo(trX, topY);
  ctx.lineTo(brX, bottomY);
  ctx.stroke();

  // Energized hit line bar glow
  ctx.shadowColor = "rgba(56, 189, 248, 0.95)";
  ctx.shadowBlur = 12 + pulse * 12;
  ctx.strokeStyle = `rgba(125, 211, 252, ${(0.52 + pulse * 0.36).toFixed(3)})`;
  ctx.lineWidth = 3.2 + pulse * 1.4;
  ctx.beginPath();
  ctx.moveTo(hitL, hitY);
  ctx.lineTo(hitR, hitY);
  ctx.stroke();
  ctx.restore();
}

/** Lightweight Canvas2D fallback when the SVG overlay is not mounted (e.g. LessonPlayer). */
function drawFallbackCanvasPads(
  ctx: CanvasRenderingContext2D,
  metrics: HighwayMetrics,
  lanes: readonly PieceId[],
  paint: Paint,
  isInfantil: boolean,
) {
  const count = lanes.length;
  for (let i = 0; i < count; i++) {
    const id = lanes[i];
    const g = buildArcadePadGeometry(metrics, id, i, count);
    const muted = isDimmed(paint.enabled, id);
    const baseColor = paint.colors[id];
    const pulse = id === "kick"
      ? paint.judge.kickFlash
      : Math.max(
          paint.judge.pieceFlash[id] ?? 0,
          id === "hihat_closed"
            ? Math.max(paint.judge.pieceFlash.hihat_open ?? 0, paint.judge.pieceFlash.hihat_pedal ?? 0)
            : 0,
        );
    ctx.save();
    ctx.globalAlpha = muted ? 0.3 : 1;
    if (typeof Path2D !== "undefined") {
      ctx.fillStyle = shadeHex(baseColor, isInfantil ? -0.14 : -0.5);
      ctx.fill(new Path2D(g.bezelWallPath));
      ctx.fillStyle = shadeHex(baseColor, isInfantil ? 0.36 : -0.2);
      ctx.fill(new Path2D(g.bezelTopPath));
      ctx.translate(0, pulse * Math.max(1.8, g.capRestH - 1.5));
      ctx.fillStyle = shadeHex(baseColor, isInfantil ? 0.56 : 0.25);
      ctx.fill(new Path2D(g.capRimPath));
      ctx.fillStyle = "rgba(255,255,255,0.45)";
      ctx.fill(new Path2D(g.capGlossPath));
    }
    ctx.restore();
  }
}
