import { PIECES } from "../pieces/mapping";
import { chimbalLane, foldOpenHihat } from "./laneLayout";
import type { PieceId, RuntimeNote } from "../types/score";
import type { Point2D } from "./arcadePads";
import { drawStyledNote } from "./glyphs";
import { drawHandBadge } from "./handBadge";
import { drawGlowPad } from "./notePad";
import { DISABLED_NOTE_ALPHA, isDimmed, type Paint } from "./paint";
import { drawHatAccent, drawPieceShape } from "./noteShape";
import { drawDrumPieceIcon, noteIconSize } from "./pieceIconImage";
import { drawMissedCross, melodicsHitX, missedRunoff2D } from "./missedNote";
import { drawHighwayBackdrop } from "./skyDecor";
import { mixHex, rgba, stagePalette } from "./stageLook";

/** Melodics-style 2D horizontal lanes. One row per visible piece, in the shared lane order. */
export function drawMelodics(paint: Paint) {
  const { ctx: bgCtx, fgCtx, w, h, beat, dt, nowMs, playing, noteParticles, streakGlow, rockActive, judge, loop, magic } = paint;
  bgCtx.clearRect(0, 0, w, h);

  const lanes = paint.lanes;
  const laneCount = lanes.length;
  const palette = stagePalette(paint.theme);
  const isInfantil = paint.experienceMode === "kids";
  // Leave a clean runoff gutter to the left of the hit line so missed notes stay visible past the track end.
  const hitX = melodicsHitX(w);

  if (!paint.stageSky) {
    drawHighwayBackdrop(
      bgCtx,
      w,
      h,
      // Rows cover the highway, so sky marks would sit on the lanes.
      { ...palette, decor: false },
      () => ({ left: 0, right: w }),
      0,
      h,
    );
  }

  if (laneCount === 0) return;
  const display = foldOpenHihat(lanes);
  const rowOf = new Map<PieceId, number>();
  display.forEach((id, index) => rowOf.set(id, index));
  const rowH = (h - 20) / display.length;

  const wakeAlpha = noteParticles ? (magic.syncLayout(`2d:${w}x${h}:${display.join(",")}`), magic.stepWake(playing, dt)) : 0;
  const tSec = nowMs * 0.001;
  const seenStampKeys = new Set<string>();

  for (let i = 0; i < display.length; i++) {
    const id = display[i];
    const dim = isDimmed(paint.enabled, id);
    const y0 = 10 + i * rowH;
    // Active track to the right of hitX
    bgCtx.fillStyle = rgba(paint.colors[id], dim ? palette.dimLaneAlpha : palette.rowAlpha);
    bgCtx.fillRect(hitX, y0, Math.max(0, w - hitX), rowH);
    // Subtle translucent runoff gutter past the end of the track (0..hitX)
    bgCtx.fillStyle = rgba(paint.colors[id], (dim ? palette.dimLaneAlpha : palette.rowAlpha) * 0.35);
    bgCtx.fillRect(0, y0, hitX, rowH);
    bgCtx.strokeStyle = palette.grid;
    bgCtx.beginPath();
    bgCtx.moveTo(0, y0 + rowH);
    bgCtx.lineTo(w, y0 + rowH);
    bgCtx.stroke();
  }

  bgCtx.strokeStyle = palette.edge;
  bgCtx.lineWidth = 3;
  bgCtx.beginPath();
  bgCtx.moveTo(hitX, 8);
  bgCtx.lineTo(hitX, h - 8);
  bgCtx.stroke();

  // Guitar Hero-style pulsing aura on 2D lanes when in Rock streak state
  if (streakGlow && rockActive) {
    const pulse = 0.55 + 0.45 * Math.sin(tSec * 6.4);
    bgCtx.save();
    const glowGrad = bgCtx.createLinearGradient(hitX, 0, w, 0);
    glowGrad.addColorStop(0, `rgba(250, 204, 21, ${(0.18 + pulse * 0.12).toFixed(3)})`);
    glowGrad.addColorStop(0.35, `rgba(56, 189, 248, ${(0.08 + pulse * 0.08).toFixed(3)})`);
    glowGrad.addColorStop(1, "rgba(250, 204, 21, 0.04)");
    bgCtx.fillStyle = glowGrad;
    bgCtx.fillRect(hitX, 10, Math.max(0, w - hitX), Math.max(0, h - 20));

    bgCtx.shadowColor = "rgba(250, 204, 21, 0.9)";
    bgCtx.shadowBlur = 12 + pulse * 12;
    bgCtx.strokeStyle = `rgba(253, 224, 71, ${(0.62 + pulse * 0.34).toFixed(3)})`;
    bgCtx.lineWidth = 3.5 + pulse * 1.6;
    bgCtx.beginPath();
    bgCtx.moveTo(hitX, 10);
    bgCtx.lineTo(w, 10);
    bgCtx.moveTo(hitX, h - 10);
    bgCtx.lineTo(w, h - 10);
    bgCtx.stroke();

    bgCtx.shadowColor = "rgba(56, 189, 248, 0.95)";
    bgCtx.strokeStyle = `rgba(125, 211, 252, ${(0.65 + pulse * 0.3).toFixed(3)})`;
    bgCtx.lineWidth = 3.5 + pulse * 1.5;
    bgCtx.beginPath();
    bgCtx.moveTo(hitX, 8);
    bgCtx.lineTo(hitX, h - 8);
    bgCtx.stroke();
    bgCtx.restore();
  }

  const vis = paint.visibleBeats;
  const trackW = Math.max(1, w - hitX - 20);
  const pxPerBeat = trackW / vis;

  const hitCenters = new Map<PieceId, Point2D>();
  for (let row = 0; row < display.length; row++) {
    const id = display[row];
    const flash = id === "kick"
      ? judge.kickFlash
      : Math.max(
          judge.pieceFlash[id] ?? 0,
          id === "hihat_closed" ? Math.max(judge.pieceFlash.hihat_open ?? 0, judge.pieceFlash.hihat_pedal ?? 0) : 0,
        );
    const cy = 10 + row * rowH + rowH / 2;
    hitCenters.set(id, { x: hitX, y: cy });
    const dim = isDimmed(paint.enabled, id);
    const color = dim ? mixHex(paint.colors[id], palette.dimToward, 0.35) : paint.colors[id];
    bgCtx.save();
    bgCtx.fillStyle = color;
    bgCtx.globalAlpha = (dim ? 0.28 : 0.55) + flash * 0.4;
    bgCtx.beginPath();
    bgCtx.arc(hitX, cy, 8 + flash * 8, 0, Math.PI * 2);
    bgCtx.fill();
    bgCtx.globalAlpha = (dim ? 0.16 : 0.28) + flash * 0.35;
    bgCtx.beginPath();
    bgCtx.arc(hitX, cy, 16 + flash * 10, 0, Math.PI * 2);
    bgCtx.fill();
    bgCtx.restore();
  }

  const visible2D: {
    note: RuntimeNote;
    row: number;
    ahead: number;
    x: number;
    cy: number;
    dimmed: boolean;
    missed: boolean;
    runoffAlpha: number;
    noteSize: number;
  }[] = [];

  for (const note of loop.active) {
    if (note.hit) continue;
    const piece = PIECES[note.piece];
    if (!piece) continue;
    const row = rowOf.get(chimbalLane(note.piece));
    if (row == null) continue;
    const ahead = note.beat - beat;
    const x = hitX + ahead * pxPerBeat;
    if (x > w + 40) continue;
    const dimmed = Boolean(note.ignored) || hatDimmed(paint.enabled, note.piece);
    const missed = Boolean(note.missed) && !dimmed;
    const runoff = missedRunoff2D(x, hitX, missed, dimmed);
    if (!runoff.visible) continue;
    const cy = 10 + row * rowH + rowH / 2;
    const noteSize = Math.min(13, rowH * 0.36);
    visible2D.push({ note, row, ahead, x, cy, dimmed, missed, runoffAlpha: runoff.alpha, noteSize });
  }

  // Stamp stationary residual magic stars onto the 2D lane floor (bgCtx, strictly beneath notes)
  if (noteParticles) {
    bgCtx.save();
    for (const item of visible2D) {
      if (item.dimmed || item.missed || item.ahead < 0) continue;
      magic.note2D(bgCtx, {
        key: `${item.note.id}-${item.note.piece}`,
        noteBeat: item.note.beat,
        ahead: item.ahead,
        visibleBeats: vis,
        laneIdx: item.row,
        x: item.x,
        y: item.cy,
        hitX,
        trackW,
        maxX: w - 4,
        laneH: rowH,
        noteSize: item.noteSize,
        noteColor: paint.colors[item.note.piece],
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

  // Draw crisp 2D notes on fgCtx over the floor magic
  for (const item of visible2D) {
    const { note, x, cy, dimmed, missed, runoffAlpha } = item;
    const piece = PIECES[note.piece];
    if (!piece) continue;
    const color = dimmed ? mixHex(paint.colors[note.piece], palette.dimToward, 0.25) : paint.colors[note.piece];
    const padH = Math.max(10, Math.min(rowH * 0.62, 28));
    const padW = Math.min(padH * 1.7, 46);
    const shape = Math.min(rowH * 0.62, 34);
    fgCtx.save();
    if (dimmed) fgCtx.globalAlpha = DISABLED_NOTE_ALPHA * runoffAlpha;
    else if (missed) fgCtx.globalAlpha = 0.86 * runoffAlpha;
    else fgCtx.globalAlpha = runoffAlpha;
    if (paint.noteStyle === "shapes") {
      drawPieceShape(fgCtx, piece.kind, x, cy, shape, Math.min(rowH, 72), color);
    } else {
      drawGlowPad(fgCtx, x, cy, padW, padH, color, !dimmed && !missed);
      if (paint.noteStyle === "instruments") {
        const mark = noteIconSize(padW, padH * 1.35, rowH * 0.78);
        drawDrumPieceIcon(fgCtx, note.piece === "hihat_pedal" ? "hihat_closed" : note.piece, color, x, cy, mark);
      } else {
        drawStyledNote(fgCtx, piece, x, cy, Math.min(padH * 0.9, 22), "notation", "#fffaf3");
      }
      if (note.piece === "hihat_open" || note.piece === "hihat_pedal") drawHatAccent(fgCtx, note.piece, x, cy, padW, padH);
    }
    fgCtx.restore();

    if (paint.showSticking) {
      const resolvedHand = note.hand ?? (paint.autoSticking ? note.autoHand : undefined);
      const isAuto = note.hand == null && paint.autoSticking && note.autoHand != null;
      if (resolvedHand) {
        const badgeSize = Math.max(14, Math.min(20, Math.round(padH * 0.74)));
        const anchorHalfW = paint.noteStyle === "shapes" ? shape * 0.44 : padW * 0.46;
        const anchorHalfH = paint.noteStyle === "shapes" ? shape * 0.42 : padH * 0.52;
        const badgeAlpha = dimmed ? DISABLED_NOTE_ALPHA * runoffAlpha : missed ? 0.86 * runoffAlpha : runoffAlpha;
        drawHandBadge(fgCtx, {
          piece: note.piece,
          hand: resolvedHand,
          isAuto,
          x: x - anchorHalfW,
          y: cy - anchorHalfH,
          size: badgeSize,
          universal: paint.useUniversalStickingNotation,
          leftHanded: paint.leftHanded,
          locale: paint.locale,
          isInfantil,
          alpha: badgeAlpha,
        });
      }
    }

    if (missed) {
      const frameW = paint.noteStyle === "shapes"
        ? piece.kind === "kick"
          ? Math.max(Math.max(10, shape * 0.4) * 2.1, Math.min(Math.min(rowH, 72) * 0.62, shape * 1.7))
          : Math.max(14, shape * 0.84)
        : padW;
      const frameH = paint.noteStyle === "shapes"
        ? piece.kind === "kick"
          ? Math.max(10, shape * 0.4)
          : Math.max(14, shape * 0.84)
        : padH;
      drawMissedCross(fgCtx, x, cy, frameW, frameH, runoffAlpha);
    }
  }

  // Impact spark bursts on fgCtx
  if (noteParticles) {
    magic.syncHitBursts(judge.hitTimes, display, hitCenters, paint.colors, paint.enabled, isInfantil);
    magic.ageAndDrawParticles(fgCtx, dt);
  }
}

function hatDimmed(enabled: Paint["enabled"], piece: PieceId): boolean {
  if (isDimmed(enabled, piece)) return true;
  return (piece === "hihat_open" || piece === "hihat_pedal") && isDimmed(enabled, "hihat_closed");
}
