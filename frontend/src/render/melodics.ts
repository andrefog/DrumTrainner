import { PIECES } from "../pieces/mapping";
import type { PieceId } from "../types/score";
import { roundRect } from "./helpers";
import { isDimmed, type Paint } from "./paint";

const ROWS: readonly { id: PieceId; y: number }[] = [
  { id: "kick", y: 0 },
  { id: "snare", y: 1 },
  { id: "hihat_closed", y: 2 },
  { id: "hihat_open", y: 2 },
  { id: "tom_high", y: 3 },
  { id: "ride", y: 4 },
  { id: "tom_mid", y: 5 },
  { id: "crash", y: 6 },
  { id: "tom_floor", y: 7 },
];

const ROW_OF: Record<string, number> = Object.fromEntries(ROWS.map((row) => [row.id, row.y]));

const LABELS = ["Bumbo", "Caixa", "Chimbal", "Tom 1", "Ride", "Tom 2", "Crash", "Surdo"];

/** Melodics-style lanes. Labels are the same Portuguese names as the piece map. */
export function drawMelodics(paint: Paint) {
  const { ctx, w, h, beat, judge, loop } = paint;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#0a0e14";
  ctx.fillRect(0, 0, w, h);

  const laneCount = 8;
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
    const row = ROW_OF[note.piece];
    if (row == null) continue;
    const ahead = note.beat - beat;
    const x = hitX + ahead * pxPerBeat;
    if (x < -40 || x > w + 40) continue;
    const cy = 10 + row * rowH + rowH / 2;
    ctx.save();
    if (note.missed) ctx.globalAlpha = 0.35;
    if (isDimmed(paint.enabled, note.piece)) ctx.globalAlpha = 0.16;
    ctx.fillStyle = piece.color;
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

  for (const row of ROWS) {
    const flash = judge.pieceFlash[row.id] ?? 0;
    if (flash <= 0.05) continue;
    const cy = 10 + row.y * rowH + rowH / 2;
    const piece = PIECES[row.id];
    ctx.save();
    ctx.globalAlpha = flash * 0.9;
    ctx.strokeStyle = piece.color;
    ctx.fillStyle = piece.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(hitX, cy, 12 + flash * 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.font = "11px Segoe UI, sans-serif";
  ctx.fillStyle = "#8b9bb0";
  ctx.textAlign = "left";
  for (let i = 0; i < LABELS.length; i++) {
    ctx.fillText(LABELS[i], 8, 10 + i * rowH + rowH * 0.62);
  }
}
