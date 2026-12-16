import { PIECES } from "../pieces/mapping";
import type { PieceId, RuntimeNote } from "../types/score";
import { drawStyledNote } from "./glyphs";
import { roundRect } from "./helpers";
import { DISABLED_NOTE_ALPHA, isDimmed, type Paint } from "./paint";

/** Rock Band–style highway. Drawing only — the clock stays in AudioContext. */
export function drawRockBand(paint: Paint) {
  const { ctx, w, h, beat, clock, judge, loop } = paint;
  ctx.clearRect(0, 0, w, h);

  const lanes = paint.lanes;
  const count = lanes.length;
  const hitY = h * 0.82;
  const topY = h * 0.08;
  const roadH = h * 0.92;
  const maxRoadW = Math.min(w * 0.9, roadH * 1.35);
  const bottomW = Math.min(maxRoadW, Math.max(160, 128 * count));
  const topW = bottomW * (count === 1 ? 0.42 : 0.34);
  const cx = w / 2;

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#0a1018");
  bg.addColorStop(1, "#05070b");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const xAt = (y: number, laneFrac: number) => {
    const t = (y - topY) / (hitY - topY);
    const half = topW / 2 + t * ((bottomW - topW) / 2);
    return cx - half + laneFrac * (half * 2);
  };

  ctx.beginPath();
  ctx.moveTo(cx - topW / 2, topY);
  ctx.lineTo(cx + topW / 2, topY);
  ctx.lineTo(cx + bottomW / 2, hitY + 20);
  ctx.lineTo(cx - bottomW / 2, hitY + 20);
  ctx.closePath();
  const roadGrad = ctx.createLinearGradient(0, topY, 0, hitY);
  roadGrad.addColorStop(0, "#141c28");
  roadGrad.addColorStop(1, "#1c2738");
  ctx.fillStyle = roadGrad;
  ctx.fill();

  if (count > 0) {
    for (let i = 0; i <= count; i++) {
      ctx.beginPath();
      ctx.strokeStyle = i === 0 || i === count ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.08)";
      ctx.lineWidth = 2;
      ctx.moveTo(xAt(topY, i / count), topY);
      ctx.lineTo(xAt(hitY + 20, i / count), hitY + 20);
      ctx.stroke();
    }
  }

  const vis = paint.visibleBeats;
  const beatStart = Math.floor(beat);
  for (let b = beatStart; b <= beatStart + vis + 1; b++) {
    const y = yForBeat(beat, b, topY, hitY, vis);
    if (y < topY || y > hitY + 20) continue;
    const isBar = b % clock.beatsPerBar === 0;
    ctx.strokeStyle = isBar ? "rgba(56,189,248,0.35)" : "rgba(255,255,255,0.08)";
    ctx.beginPath();
    ctx.moveTo(xAt(y, 0), y);
    ctx.lineTo(xAt(y, 1), y);
    ctx.stroke();
  }

  if (count === 0) return;

  const slot = new Map<PieceId, number>();
  lanes.forEach((id, index) => slot.set(id, index));

  for (const note of loop.active) {
    if (note.hit || !slot.has(note.piece)) continue;
    const y = yForBeat(beat, note.beat, topY, hitY, vis);
    if (y < topY - 20 || y > hitY + 40) continue;
    drawNote(paint, note, y, xAt, hitY, slot.get(note.piece) ?? 0, count);
  }

  for (let lane = 0; lane < count; lane++) {
    const id = lanes[lane];
    const x0 = xAt(hitY, lane / count);
    const x1 = xAt(hitY, (lane + 1) / count);
    const rw = x1 - x0;
    const pulse = id === "kick" ? judge.kickFlash : (judge.pieceFlash[id] ?? 0);
    const color = paint.colors[id];
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.25 + pulse * 0.55;
    ctx.lineWidth = 3 + pulse * 4;
    roundRect(ctx, x0 + rw * 0.12, hitY - 14, rw * 0.76, 28, 8);
    ctx.fill();
    ctx.globalAlpha = 0.85;
    ctx.stroke();
    if (pulse > 0.2) {
      ctx.globalAlpha = pulse * 0.7;
      ctx.beginPath();
      ctx.arc((x0 + x1) / 2, hitY, 22 + pulse * 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = pulse * 0.85;
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc((x0 + x1) / 2, hitY, 6 + pulse * 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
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
  const scale = 0.72 + 0.28 * Math.max(0, Math.min(1, (y - 40) / (hitY - 40)));
  const x0 = xAt(y, index / count);
  const x1 = xAt(y, (index + 1) / count);
  const cx = (x0 + x1) / 2;
  const laneW = Math.max(12, x1 - x0);
  const size = Math.min(52, laneW * 0.62) * scale;
  ctx.save();
  if (note.ignored || isDimmed(paint.enabled, note.piece)) ctx.globalAlpha = DISABLED_NOTE_ALPHA;
  else if (note.missed) ctx.globalAlpha = 0.35;
  const color = paint.colors[note.piece];
  ctx.fillStyle = color;

  if (!drawStyledNote(ctx, piece, cx, y, size, paint.noteStyle, color)) {
    const radius = size * 0.38;
    ctx.beginPath();
    if (piece.kind === "kick") {
      roundRect(ctx, cx - laneW * 0.28, y - 8 * scale, laneW * 0.56, 16 * scale, 5);
      ctx.fill();
    } else if (piece.kind.includes("cymbal")) {
      ctx.moveTo(cx, y - radius);
      ctx.lineTo(cx + radius, y);
      ctx.lineTo(cx, y + radius * 0.55);
      ctx.lineTo(cx - radius, y);
      ctx.closePath();
      ctx.fill();
      if (piece.kind === "cymbal_open") {
        ctx.strokeStyle = "#fff7a0";
        ctx.lineWidth = 3 * scale;
        ctx.beginPath();
        ctx.arc(cx, y, radius + 5 * scale, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else {
      ctx.arc(cx, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (note.missed) {
    ctx.strokeStyle = "#7f1d1d";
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
