import { PIECES } from "../pieces/mapping";
import type { PieceId, RuntimeNote } from "../types/score";
import {
  buildArcadePadGeometry,
  getHighwayMetrics,
  shadeHex,
  type HighwayMetrics,
  type Point2D,
} from "./arcadePads";
import { drawStyledNote } from "./glyphs";
import { chimbalLane } from "./laneLayout";
import { drawHatAccent, drawPieceShape } from "./noteShape";
import { drawDrumPieceIcon, noteIconSize } from "./pieceIconImage";
import { drawMissedCross, missedRunoff3D } from "./missedNote";
import { drawGlowPad } from "./notePad";
import { DISABLED_NOTE_ALPHA, isDimmed, type Paint } from "./paint";
import { drawHighwayBackdrop } from "./skyDecor";
import { mixHex, rgba, stagePalette } from "./stageLook";

/**
 * Rock Band–style 3D highway.
 * Layer 1 (paint.ctx / bgCtx): highway surface, lane washes, rails, beat lines, hit line, residual floor magic.
 * Layer 2 (PerspectiveArcadePadsSvg in React): pure SVG double-tier 3D arcade pads.
 * Layer 3 (paint.fgCtx / fgCtx): falling notes (Instruments / Shapes / Notation) + impact spark bursts.
 */
export function drawRockBand(paint: Paint) {
  const { ctx: bgCtx, fgCtx, w, h, beat, dt, nowMs, playing, visualEffects, clock, judge, loop, magic } = paint;
  bgCtx.clearRect(0, 0, w, h);

  const lanes = paint.lanes;
  const count = lanes.length;
  const palette = stagePalette(paint.theme);
  const isInfantil = paint.theme === "infantil";
  const isClaro = paint.theme === "claro";
  const metrics = getHighwayMetrics(w, h, Math.max(1, count));
  const { topY, bottomY, hitT, hitY, lerpX, lerpY } = metrics;
  const spanY = Math.max(1, bottomY - topY);

  const wakeAlpha = visualEffects ? (magic.syncLayout(`3d:${w}x${h}:${lanes.join(",")}`), magic.stepWake(playing, dt)) : 0;
  const tSec = nowMs * 0.001;
  const seenStampKeys = new Set<string>();

  if (!paint.stageSky) {
    drawHighwayBackdrop(
      bgCtx,
      w,
      h,
      visualEffects ? palette : { ...palette, decor: false },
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

  // 1. Soft base highway backdrop (on bottom canvas)
  bgCtx.save();
  bgCtx.beginPath();
  bgCtx.moveTo(lerpX(0, 0), topY);
  bgCtx.lineTo(lerpX(1, 0), topY);
  bgCtx.lineTo(lerpX(1, 1), bottomY);
  bgCtx.lineTo(lerpX(0, 1), bottomY);
  bgCtx.closePath();

  const bgGrad = bgCtx.createLinearGradient(0, topY, 0, bottomY);
  if (isInfantil) {
    bgGrad.addColorStop(0, "rgba(63, 76, 178, 0)");
    bgGrad.addColorStop(0.24, "rgba(56, 62, 148, 0.56)");
    bgGrad.addColorStop(1, "rgba(38, 43, 114, 0.84)");
  } else if (isClaro) {
    bgGrad.addColorStop(0, "rgba(38, 50, 68, 0)");
    bgGrad.addColorStop(0.22, "rgba(30, 41, 59, 0.62)");
    bgGrad.addColorStop(1, "rgba(22, 32, 48, 0.84)");
  } else {
    bgGrad.addColorStop(0, "rgba(15, 21, 36, 0)");
    bgGrad.addColorStop(0.22, "rgba(13, 18, 32, 0.88)");
    bgGrad.addColorStop(1, "rgba(9, 13, 24, 0.97)");
  }
  bgCtx.fillStyle = bgGrad;
  bgCtx.fill();

  // 2. Subtle colored lane washes
  for (let i = 0; i < count; i++) {
    const id = lanes[i];
    const color = paint.colors[id];
    const muted = isDimmed(paint.enabled, id);
    const f0 = i / count;
    const f1 = (i + 1) / count;

    bgCtx.beginPath();
    bgCtx.moveTo(lerpX(f0, 0), topY);
    bgCtx.lineTo(lerpX(f1, 0), topY);
    bgCtx.lineTo(lerpX(f1, 1), bottomY);
    bgCtx.lineTo(lerpX(f0, 1), bottomY);
    bgCtx.closePath();

    const laneGrad = bgCtx.createLinearGradient(0, topY, 0, bottomY);
    const baseAlpha = muted ? 0.03 : isInfantil ? 0.34 : isClaro ? 0.24 : 0.16;
    laneGrad.addColorStop(0, rgba(color, 0));
    laneGrad.addColorStop(0.28, rgba(color, baseAlpha * 0.35));
    laneGrad.addColorStop(1, rgba(color, baseAlpha));
    bgCtx.fillStyle = laneGrad;
    bgCtx.fill();
  }

  // 3. Crisp lane dividers + beveled lilac outer rails in Infantil
  for (let i = 0; i <= count; i++) {
    const frac = i / count;
    const isOuter = i === 0 || i === count;

    if (isOuter && isInfantil) {
      bgCtx.beginPath();
      bgCtx.moveTo(lerpX(frac, 0), topY);
      bgCtx.lineTo(lerpX(frac, 1), bottomY);
      const railGrad = bgCtx.createLinearGradient(0, topY, 0, bottomY);
      railGrad.addColorStop(0, "rgba(139, 116, 232, 0)");
      railGrad.addColorStop(0.3, "rgba(139, 116, 232, 0.72)");
      railGrad.addColorStop(1, "rgba(167, 139, 250, 0.98)");
      bgCtx.strokeStyle = railGrad;
      bgCtx.lineWidth = 7;
      bgCtx.stroke();

      bgCtx.strokeStyle = "rgba(255, 255, 255, 0.55)";
      bgCtx.lineWidth = 1.6;
      bgCtx.stroke();
      continue;
    }

    bgCtx.beginPath();
    bgCtx.moveTo(lerpX(frac, 0), topY);
    bgCtx.lineTo(lerpX(frac, 1), bottomY);
    const divGrad = bgCtx.createLinearGradient(0, topY, 0, bottomY);
    divGrad.addColorStop(0, "rgba(255,255,255,0)");
    divGrad.addColorStop(0.28, isOuter ? "rgba(255,255,255,0.42)" : "rgba(255,255,255,0.22)");
    divGrad.addColorStop(1, isOuter ? "rgba(255,255,255,0.72)" : "rgba(255,255,255,0.34)");
    bgCtx.strokeStyle = divGrad;
    bgCtx.lineWidth = isOuter ? 2.4 : 1.25;
    bgCtx.stroke();
  }

  // 4. Scrolling horizontal beat lines (stay strictly inside the track)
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

  // 5. Subtle hit line beneath the 3D SVG arcade buttons + crisp front track edge
  bgCtx.beginPath();
  bgCtx.moveTo(lerpX(0, hitT), hitY);
  bgCtx.lineTo(lerpX(1, hitT), hitY);
  bgCtx.strokeStyle = isInfantil ? "rgba(255,255,255,0.4)" : "rgba(56,189,248,0.42)";
  bgCtx.lineWidth = 2;
  bgCtx.stroke();

  bgCtx.beginPath();
  bgCtx.moveTo(lerpX(0, 1), bottomY);
  bgCtx.lineTo(lerpX(1, 1), bottomY);
  bgCtx.strokeStyle = isInfantil ? "rgba(196, 181, 253, 0.72)" : "rgba(255, 255, 255, 0.26)";
  bgCtx.lineWidth = isInfantil ? 3 : 2;
  bgCtx.stroke();
  bgCtx.restore();

  // 6. Collect visible notes with shared perspective coordinates
  const slot = new Map<PieceId, number>();
  lanes.forEach((id, index) => slot.set(id, index));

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
    const laneIdx = slot.get(laneId);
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
  if (visualEffects) {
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
  if (visualEffects) {
    const padCenters = new Map<PieceId, Point2D>();
    const padCenterT = Math.min(0.935, hitT + 0.014);
    const cy = lerpY(padCenterT) - 5;
    for (let i = 0; i < count; i++) {
      padCenters.set(lanes[i], { x: lerpX((i + 0.5) / count, padCenterT), y: cy });
    }
    magic.syncHitBursts(judge.hitTimes, lanes, padCenters, paint.colors, paint.enabled, isInfantil);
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
