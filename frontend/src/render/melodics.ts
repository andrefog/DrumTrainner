import { PIECES } from "../pieces/mapping";
import type { PieceId } from "../types/score";
import { drawPieceIcon, drawStyledNote } from "./glyphs";
import { roundRect } from "./helpers";
import { drawGlowPad } from "./notePad";
import { DISABLED_NOTE_ALPHA, isDimmed, type Paint } from "./paint";
import { drawHighwayBackdrop } from "./skyDecor";
import { mixHex, rgba, stagePalette } from "./stageLook";

/** Melodics-style lanes. One row per visible piece, in the shared lane order. */
export function drawMelodics(paint: Paint) {
  const { ctx, w, h, beat, judge, loop } = paint;
  ctx.clearRect(0, 0, w, h);

  const lanes = paint.lanes;
  const laneCount = lanes.length;
  const palette = stagePalette(paint.theme);
  const hitX = w * 0.18;

  drawHighwayBackdrop(
    ctx,
    w,
    h,
    // Rows cover the whole stage, so sky marks would sit on the lanes.
    { ...palette, decor: false },
    () => ({ left: 0, right: w }),
    0,
    h,
  );

  if (laneCount === 0) return;
  const rowOf = new Map<PieceId, number>();
  lanes.forEach((id, index) => rowOf.set(id, index));
  const rowH = (h - 20) / laneCount;

  for (let i = 0; i < laneCount; i++) {
    const id = lanes[i];
    const dim = isDimmed(paint.enabled, id);
    ctx.fillStyle = rgba(paint.colors[id], dim ? palette.dimLaneAlpha : palette.laneAlpha);
    ctx.fillRect(0, 10 + i * rowH, w, rowH);
    ctx.strokeStyle = palette.grid;
    ctx.beginPath();
    ctx.moveTo(0, 10 + (i + 1) * rowH);
    ctx.lineTo(w, 10 + (i + 1) * rowH);
    ctx.stroke();
  }

  ctx.strokeStyle = palette.edge;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(hitX, 8);
  ctx.lineTo(hitX, h - 8);
  ctx.stroke();

  const vis = paint.visibleBeats;
  const pxPerBeat = (w - hitX - 20) / vis;

  for (const note of loop.active) {
    if (note.hit) continue;
    const piece = PIECES[note.piece];
    if (!piece) continue;
    const row = rowOf.get(note.piece);
    if (row == null) continue;
    const ahead = note.beat - beat;
    const x = hitX + ahead * pxPerBeat;
    if (x < -40 || x > w + 40) continue;
    const cy = 10 + row * rowH + rowH / 2;
    const dimmed = note.ignored || isDimmed(paint.enabled, note.piece);
    const missed = Boolean(note.missed) && !dimmed;
    const color = dimmed ? mixHex(paint.colors[note.piece], palette.dimToward, 0.25) : paint.colors[note.piece];
    const padH = Math.max(10, Math.min(rowH * 0.62, 28));
    const padW = Math.min(padH * 1.7, 46);
    ctx.save();
    if (dimmed) ctx.globalAlpha = DISABLED_NOTE_ALPHA;
    else if (missed) ctx.globalAlpha = 0.4;
    drawGlowPad(ctx, x, cy, padW, padH, color, !dimmed && !missed);
    if (paint.noteStyle !== "shapes") {
      drawStyledNote(ctx, piece, x, cy, Math.min(padH * 0.9, 22), paint.noteStyle, "#fffaf3");
    }
    if (missed) {
      ctx.strokeStyle = "rgba(80, 24, 36, 0.8)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 8, cy - 8);
      ctx.lineTo(x + 8, cy + 8);
      ctx.moveTo(x + 8, cy - 8);
      ctx.lineTo(x - 8, cy + 8);
      ctx.stroke();
    }
    ctx.restore();
  }

  for (let row = 0; row < laneCount; row++) {
    const id = lanes[row];
    const flash = id === "kick" ? judge.kickFlash : (judge.pieceFlash[id] ?? 0);
    const cy = 10 + row * rowH + rowH / 2;
    const dim = isDimmed(paint.enabled, id);
    const color = dim ? mixHex(paint.colors[id], palette.dimToward, 0.35) : paint.colors[id];
    ctx.save();
    ctx.fillStyle = color;
    ctx.globalAlpha = (dim ? 0.28 : 0.55) + flash * 0.4;
    ctx.beginPath();
    ctx.arc(hitX, cy, 8 + flash * 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = (dim ? 0.16 : 0.28) + flash * 0.35;
    ctx.beginPath();
    ctx.arc(hitX, cy, 16 + flash * 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  for (let i = 0; i < laneCount; i++) {
    const id = lanes[i];
    const piece = PIECES[id];
    const cy = 10 + i * rowH + rowH / 2;
    ctx.save();
    const color = paint.colors[id];
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    if (paint.noteStyle === "shapes") {
      ctx.font = "12px Trebuchet MS, Segoe UI, sans-serif";
      ctx.fillStyle = "#f8fafc";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(piece.label, 8, cy);
    } else if (paint.noteStyle === "instruments") {
      const icon = Math.min(28, rowH * 0.72);
      ctx.fillStyle = "rgba(8, 12, 20, 0.38)";
      roundRect(ctx, 22 - icon / 2 - 3, cy - icon / 2 - 3, icon + 6, icon + 6, 8);
      ctx.fill();
      ctx.fillStyle = color;
      drawPieceIcon(ctx, id, 22, cy, icon);
    } else {
      drawStyledNote(ctx, piece, 22, cy, Math.min(22, rowH * 0.55), "notation", "#fffaf3");
    }
    ctx.restore();
  }
}
