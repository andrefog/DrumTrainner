import { PIECES } from "../pieces/mapping";
import { chimbalLane, foldOpenHihat } from "./laneLayout";
import type { PieceId } from "../types/score";
import { drawStyledNote } from "./glyphs";
import { drawGlowPad } from "./notePad";
import { DISABLED_NOTE_ALPHA, isDimmed, type Paint } from "./paint";
import { drawHatAccent, drawPieceShape } from "./noteShape";
import { drawDrumPieceIcon, noteIconSize } from "./pieceIconImage";
import { drawHighwayBackdrop } from "./skyDecor";
import { mixHex, rgba, stagePalette } from "./stageLook";

/** Melodics-style lanes. One row per visible piece, in the shared lane order. */
export function drawMelodics(paint: Paint) {
  const { ctx, w, h, beat, judge, loop } = paint;
  ctx.clearRect(0, 0, w, h);

  const lanes = paint.lanes;
  const laneCount = lanes.length;
  const palette = stagePalette(paint.theme);
  // The piece dock stands outside the canvas, so the hit line can sit near the left edge.
  const hitX = 28;

  if (!paint.stageSky) {
    drawHighwayBackdrop(
      ctx,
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

  for (let i = 0; i < display.length; i++) {
    const id = display[i];
    const dim = isDimmed(paint.enabled, id);
    ctx.fillStyle = rgba(paint.colors[id], dim ? palette.dimLaneAlpha : palette.rowAlpha);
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
    const row = rowOf.get(chimbalLane(note.piece));
    if (row == null) continue;
    const ahead = note.beat - beat;
    const x = hitX + ahead * pxPerBeat;
    if (x < -40 || x > w + 40) continue;
    const cy = 10 + row * rowH + rowH / 2;
    const dimmed = note.ignored || hatDimmed(paint.enabled, note.piece);
    const missed = Boolean(note.missed) && !dimmed;
    const color = dimmed ? mixHex(paint.colors[note.piece], palette.dimToward, 0.25) : paint.colors[note.piece];
    const padH = Math.max(10, Math.min(rowH * 0.62, 28));
    const padW = Math.min(padH * 1.7, 46);
    ctx.save();
    if (dimmed) ctx.globalAlpha = DISABLED_NOTE_ALPHA;
    else if (missed) ctx.globalAlpha = 0.4;
    if (paint.noteStyle === "shapes") {
      const shape = Math.min(rowH * 0.62, 34);
      drawPieceShape(ctx, piece.kind, x, cy, shape, Math.min(rowH, 72), color);
    } else {
      drawGlowPad(ctx, x, cy, padW, padH, color, !dimmed && !missed);
      if (paint.noteStyle === "instruments") {
        const mark = noteIconSize(padW, padH * 1.35, rowH * 0.78);
        drawDrumPieceIcon(ctx, note.piece === "hihat_pedal" ? "hihat_closed" : note.piece, color, x, cy, mark);
      } else {
        drawStyledNote(ctx, piece, x, cy, Math.min(padH * 0.9, 22), "notation", "#fffaf3");
      }
      if (note.piece === "hihat_open" || note.piece === "hihat_pedal") drawHatAccent(ctx, note.piece, x, cy, padW, padH);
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

  for (let row = 0; row < display.length; row++) {
    const id = display[row];
    const flash = id === "kick"
      ? judge.kickFlash
      : Math.max(
          judge.pieceFlash[id] ?? 0,
          id === "hihat_closed" ? Math.max(judge.pieceFlash.hihat_open ?? 0, judge.pieceFlash.hihat_pedal ?? 0) : 0,
        );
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

}

function hatDimmed(enabled: Paint["enabled"], piece: PieceId): boolean {
  if (isDimmed(enabled, piece)) return true;
  return (piece === "hihat_open" || piece === "hihat_pedal") && isDimmed(enabled, "hihat_closed");
}
