import { PIECES } from "../pieces/mapping";
import type { PieceId } from "../types/score";
import { drawPieceIcon, drawStyledNote } from "./glyphs";
import { roundRect } from "./helpers";
import { DISABLED_NOTE_ALPHA, isDimmed, type Paint } from "./paint";

/** Melodics-style lanes. One row per visible piece, in the shared lane order. */
export function drawMelodics(paint: Paint) {
  const { ctx, w, h, beat, judge, loop } = paint;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#0a0e14";
  ctx.fillRect(0, 0, w, h);

  const lanes = paint.lanes;
  const laneCount = lanes.length;
  if (laneCount === 0) return;
  const rowOf = new Map<PieceId, number>();
  lanes.forEach((id, index) => rowOf.set(id, index));
  const hitX = w * 0.18;
  const rowH = (h - 20) / laneCount;

  for (let i = 0; i < laneCount; i++) {
    ctx.fillStyle = i % 2 ? "#101722" : "#0d131c";
    ctx.fillRect(0, 10 + i * rowH, w, rowH);
  }

  ctx.strokeStyle = "rgba(255,255,255,0.5)";
  ctx.lineWidth = 2;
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
    ctx.save();
    if (note.ignored || isDimmed(paint.enabled, note.piece)) ctx.globalAlpha = DISABLED_NOTE_ALPHA;
    else if (note.missed) ctx.globalAlpha = 0.35;
    const color = paint.colors[note.piece];
    ctx.fillStyle = color;
    const gem = Math.min(piece.kind === "kick" ? 36 : 28, rowH * 0.72);
    if (!drawStyledNote(ctx, piece, x, cy, gem, paint.noteStyle, color)) {
      if (piece.kind.includes("cymbal")) {
        ctx.beginPath();
        ctx.arc(x, cy, 10, 0, Math.PI * 2);
        ctx.fill();
        if (piece.kind === "cymbal_open") {
          ctx.strokeStyle = "#fff7a0";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(x, cy, 14, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (piece.kind === "kick") {
        roundRect(ctx, x - 18, cy - 8, 36, 16, 4);
        ctx.fill();
      } else {
        roundRect(ctx, x - 12, cy - 10, 24, 20, 4);
        ctx.fill();
      }
    }
    if (note.missed) {
      ctx.strokeStyle = "#7f1d1d";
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
    if (flash <= 0.05) continue;
    const cy = 10 + row * rowH + rowH / 2;
    const color = paint.colors[id];
    ctx.save();
    ctx.globalAlpha = flash * 0.9;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(hitX, cy, 12 + flash * 8, 0, Math.PI * 2);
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
      ctx.fillStyle = "#8b9bb0";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(piece.label, 8, cy);
    } else if (paint.noteStyle === "instruments") {
      drawPieceIcon(ctx, id, 22, cy, Math.min(28, rowH * 0.72));
    } else {
      drawStyledNote(ctx, piece, 22, cy, Math.min(22, rowH * 0.55), "notation", color);
    }
    ctx.restore();
  }
}
