import type { PieceColors } from "../pieces/colors";
import { PIECES } from "../pieces/mapping";
import type { PieceId } from "../types/score";
import { DISABLED_NOTE_ALPHA, isDimmed, type Paint } from "./paint";
import type { RenderSoftHud } from "./soft";

/** Staff offsets in units of the staff gap. Missing pieces fall on the middle line. */
const STAFF_FACTOR: Record<string, number> = {
  crash: -0.85,
  hihat_closed: -0.5,
  hihat_open: -0.5,
  hihat_pedal: -0.5,
  ride: 0,
  tom_high: 0.5,
  tom_mid: 1,
  snare: 1.5,
  tom_floor: 2.5,
  kick: 3.5,
};

export function staffY(pieceId: string, staffTop: number, gap: number): number {
  const factor = STAFF_FACTOR[pieceId];
  return staffTop + gap * (factor == null ? 2 : factor);
}

export function drawStaffScroll(paint: Paint) {
  const { ctx, w, h, beat, judge, loop, themeDef } = paint;
  const staff = themeDef.staff;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = staff.paperBg;
  ctx.fillRect(0, 0, w, h);

  const staffTop = h * 0.28;
  const gap = Math.min(18, h * 0.04);
  const hitX = w * 0.2;
  const vis = paint.visibleBeats;
  const pxPerBeat = (w - hitX - 30) / vis;

  drawStaffLines(ctx, staffTop, gap, 40, w - 20, staff.lineColor, 1.5);
  drawClef(ctx, staffTop, gap, staff.noteheadColor);

  ctx.strokeStyle = staff.playheadColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(hitX, staffTop - gap);
  ctx.lineTo(hitX, staffTop + gap * 5);
  ctx.stroke();

  for (const note of loop.active) {
    if (note.hit) continue;
    const ahead = note.beat - beat;
    const x = hitX + ahead * pxPerBeat;
    if (x < 60 || x > w + 20) continue;
    drawStaffNote(ctx, note, x, staffTop, gap, paint.colored, paint.enabled, paint.colors);
  }

  let flash = 0;
  let flashColor = "#111";
  for (const [id, amount] of Object.entries(judge.pieceFlash)) {
    if (amount > flash) {
      flash = amount;
      flashColor = PIECES[id as PieceId]?.color ?? flashColor;
    }
  }
  if (flash > 0.05) {
    ctx.save();
    ctx.globalAlpha = flash * 0.85;
    ctx.strokeStyle = flashColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(hitX, staffTop - gap);
    ctx.lineTo(hitX, staffTop + gap * 5);
    ctx.stroke();
    ctx.restore();
  }
}

export function drawUpperStaff(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  beat: number,
  paint: Pick<Paint, "clock" | "loop" | "enabled" | "colors" | "themeDef">,
  soft: RenderSoftHud,
) {
  const { clock, loop, themeDef } = paint;
  if (!loop.score) return;
  const staff = themeDef.staff;
  ctx.clearRect(0, 0, w, h);

  const absBar = Math.floor(beat / clock.beatsPerBar);
  const { section, localBar } = loop.sectionAtBar(absBar);
  const notes = loop.notesForLocalBar(localBar);
  const beatInBar = beat % clock.beatsPerBar;

  const staffTop = 22;
  const gap = 8;
  const left = 70;
  const right = w - 24;
  const width = right - left;

  drawStaffLines(ctx, staffTop, gap, left, right, staff.lineColor, 1);

  ctx.font = "700 11px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  for (let b = 0; b < 4; b++) {
    const x = left + ((b + 0.05) / 4) * width;
    const active = Math.floor(beatInBar) === b;
    ctx.fillStyle = active ? staff.barLineColor : staff.restColor;
    ctx.fillText(String(b + 1), x, 14);
    if (active) ctx.fillRect(x - 8, staffTop + gap * 4 + 6, 16, 3);
  }

  for (const pn of notes) {
    const x = left + (pn.t / 4) * width;
    drawStaffNote(ctx, { piece: pn.piece, missed: false }, x, staffTop, gap, true, paint.enabled, paint.colors);
  }

  soft.onSectionLabel?.(
    `Seção: ${section.name} · compasso ${localBar - section.startBar + 1}/${section.barCount}`,
  );
}

function drawStaffLines(
  ctx: CanvasRenderingContext2D,
  staffTop: number,
  gap: number,
  left: number,
  right: number,
  color = "#1a1a1a",
  width = 1.5,
) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  for (let i = 0; i < 5; i++) {
    const y = staffTop + i * gap;
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(right, y);
    ctx.stroke();
  }
}

function drawClef(ctx: CanvasRenderingContext2D, staffTop: number, gap: number, color = "#222") {
  ctx.fillStyle = color;
  const clefX = 48;
  const clefTop = staffTop;
  const clefBot = staffTop + gap * 4;
  ctx.fillRect(clefX, clefTop, 5, clefBot - clefTop);
  ctx.fillRect(clefX + 10, clefTop, 5, clefBot - clefTop);
}

function drawStaffNote(
  ctx: CanvasRenderingContext2D,
  note: { piece: string; missed: boolean; ignored?: boolean },
  x: number,
  staffTop: number,
  gap: number,
  colored: boolean,
  enabled: ReadonlySet<PieceId> | null,
  colors: PieceColors,
) {
  const piece = PIECES[note.piece as keyof typeof PIECES];
  if (!piece) return;
  const y = staffY(note.piece, staffTop, gap);
  const col = colored ? (colors?.[note.piece as PieceId] ?? piece.color) : "#111";
  ctx.save();
  if (note.ignored || isDimmed(enabled, note.piece)) ctx.globalAlpha = DISABLED_NOTE_ALPHA;
  else if (note.missed) ctx.globalAlpha = 0.35;
  ctx.fillStyle = col;
  ctx.strokeStyle = col;

  const isX =
    piece.kind.includes("cymbal") ||
    note.piece === "ride" ||
    note.piece === "crash" ||
    note.piece.includes("hihat");
  if (isX) {
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x - 7, y - 7);
    ctx.lineTo(x + 7, y + 7);
    ctx.moveTo(x + 7, y - 7);
    ctx.lineTo(x - 7, y + 8);
    ctx.stroke();
    if (note.piece === "hihat_open") {
      ctx.beginPath();
      ctx.arc(x, y + 12, 4, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (note.piece === "hihat_pedal") {
      ctx.beginPath();
      ctx.moveTo(x - 6, y + 12);
      ctx.lineTo(x + 6, y + 12);
      ctx.stroke();
    }
    if (note.piece === "crash") {
      ctx.beginPath();
      ctx.moveTo(x - 10, y - 12);
      ctx.lineTo(x + 10, y - 16);
      ctx.stroke();
    }
  } else {
    ctx.beginPath();
    ctx.ellipse(x, y, 8, 6, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1.6;
    const stemDown = note.piece === "kick";
    ctx.beginPath();
    if (stemDown) {
      ctx.moveTo(x - 8, y);
      ctx.lineTo(x - 8, y + gap * 2.2);
    } else {
      ctx.moveTo(x + 8, y);
      ctx.lineTo(x + 8, y - gap * 2.2);
    }
    ctx.stroke();
  }

  if (note.missed) {
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = "#7f1d1d";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 10, y - 10);
    ctx.lineTo(x + 10, y + 10);
    ctx.moveTo(x + 10, y - 10);
    ctx.lineTo(x - 10, y + 10);
    ctx.stroke();
  }
  ctx.restore();
}
