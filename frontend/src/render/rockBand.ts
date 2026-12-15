import { LANE_COLORS, PIECES } from "../pieces/mapping";
import type { RuntimeNote } from "../types/score";
import { roundRect } from "./helpers";
import { isDimmed, type Paint } from "./paint";

/** Rock Band–style highway. Drawing only — the clock stays in AudioContext. */
export function drawRockBand(paint: Paint) {
  const { ctx, w, h, beat, clock, judge, loop } = paint;
  ctx.clearRect(0, 0, w, h);

  const hitY = h * 0.82;
  const topY = h * 0.08;
  const roadH = h * 0.92;
  const maxRoadW = Math.min(w * 0.72, roadH * 1.15);
  const bottomW = maxRoadW;
  const topW = maxRoadW * 0.28;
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

  for (let i = 0; i <= 4; i++) {
    ctx.beginPath();
    ctx.strokeStyle = i === 0 || i === 4 ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.08)";
    ctx.lineWidth = 2;
    ctx.moveTo(xAt(topY, i / 4), topY);
    ctx.lineTo(xAt(hitY + 20, i / 4), hitY + 20);
    ctx.stroke();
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

  if (judge.kickFlash > 0) {
    ctx.save();
    ctx.globalAlpha = judge.kickFlash * 0.35;
    ctx.fillStyle = "#f97316";
    ctx.fillRect(cx - bottomW / 2, hitY - 10, bottomW, 24);
    ctx.restore();
  }

  for (const note of loop.active) {
    if (note.hit) continue;
    const y = yForBeat(beat, note.beat, topY, hitY, vis);
    if (y < topY - 20 || y > hitY + 40) continue;
    drawNote(paint, note, y, xAt, hitY);
  }

  for (let lane = 0; lane < 4; lane++) {
    const x0 = xAt(hitY, lane / 4);
    const x1 = xAt(hitY, (lane + 1) / 4);
    const rw = x1 - x0;
    const pulse = judge.receptorPulse[lane];
    ctx.save();
    ctx.strokeStyle = LANE_COLORS[lane];
    ctx.fillStyle = LANE_COLORS[lane];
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
) {
  const piece = PIECES[note.piece];
  if (!piece) return;
  const ctx = paint.ctx;
  const scale = 0.45 + 0.55 * Math.max(0, Math.min(1, (y - 40) / (hitY - 40)));
  ctx.save();
  if (note.missed) ctx.globalAlpha = 0.35;
  if (isDimmed(paint.enabled, note.piece)) ctx.globalAlpha = 0.16;

  if (piece.kind === "kick") {
    const x0 = xAt(y, 0.05);
    const x1 = xAt(y, 0.95);
    ctx.fillStyle = piece.color;
    ctx.globalAlpha = note.missed ? 0.3 : 0.85;
    roundRect(ctx, x0, y - 7 * scale, x1 - x0, 14 * scale, 4);
    ctx.fill();
  } else {
    const lane = piece.lane;
    const x0 = xAt(y, lane / 4);
    const x1 = xAt(y, (lane + 1) / 4);
    const cx = (x0 + x1) / 2;
    const r = (piece.kind.includes("cymbal") ? 14 : 16) * scale;
    ctx.fillStyle = piece.color;
    ctx.beginPath();
    if (piece.kind.includes("cymbal")) {
      ctx.moveTo(cx, y - r);
      ctx.lineTo(cx + r, y);
      ctx.lineTo(cx, y + r * 0.55);
      ctx.lineTo(cx - r, y);
      ctx.closePath();
    } else {
      ctx.arc(cx, y, r, 0, Math.PI * 2);
    }
    ctx.fill();
    if (piece.kind === "cymbal_open") {
      ctx.strokeStyle = "#fff7a0";
      ctx.lineWidth = 3 * scale;
      ctx.beginPath();
      ctx.arc(cx, y, r + 5 * scale, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  if (note.missed) {
    ctx.strokeStyle = "#7f1d1d";
    ctx.lineWidth = 2;
    const cx =
      piece.kind === "kick"
        ? (xAt(y, 0) + xAt(y, 1)) / 2
        : (xAt(y, piece.lane / 4) + xAt(y, (piece.lane + 1) / 4)) / 2;
    ctx.beginPath();
    ctx.moveTo(cx - 8, y - 8);
    ctx.lineTo(cx + 8, y + 8);
    ctx.moveTo(cx + 8, y - 8);
    ctx.lineTo(cx - 8, y + 8);
    ctx.stroke();
  }
  ctx.restore();
}
