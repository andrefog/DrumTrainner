import type { NoteStyle } from "../prefs/uiPrefs";
import type { PieceId } from "../types/score";
import { PIECE_ART, isCymbalPiece } from "../pieces/art";
import type { PieceDef } from "../pieces/mapping";

const paths = new Map<string, Path2D>();

function pathFor(d: string): Path2D {
  let cached = paths.get(d);
  if (!cached) {
    cached = new Path2D(d);
    paths.set(d, cached);
  }
  return cached;
}

/** Draw the shared silhouette. `size` is the box in CSS pixels. */
export function drawPieceIcon(
  ctx: CanvasRenderingContext2D,
  id: PieceId,
  x: number,
  y: number,
  size: number,
) {
  ctx.save();
  ctx.translate(x - size / 2, y - size / 2);
  ctx.scale(size / 64, size / 64);
  ctx.lineJoin = "round";
  ctx.lineWidth = 64 / Math.max(12, size) + 1.5;
  ctx.strokeStyle = "rgba(0,0,0,0.28)";
  for (const d of PIECE_ART[id]) {
    const path = pathFor(d);
    ctx.stroke(path);
    ctx.fill(path, "evenodd");
  }
  ctx.restore();
}

/**
 * Instrument icons or notation heads. Returns false so the caller keeps
 * the classic gem shapes.
 */
export function drawStyledNote(
  ctx: CanvasRenderingContext2D,
  piece: PieceDef,
  x: number,
  y: number,
  size: number,
  style: NoteStyle,
  color: string,
): boolean {
  if (style === "shapes") return false;
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  if (style === "instruments") {
    drawPieceIcon(ctx, piece.id, x, y, size);
  } else if (isCymbalPiece(piece.id)) {
    strokeX(ctx, x, y, size * 0.38);
    if (piece.id === "hihat_open") {
      ctx.lineWidth = Math.max(1.5, size * 0.06);
      ctx.beginPath();
      ctx.arc(x, y, size * 0.46, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else {
    ctx.beginPath();
    ctx.ellipse(x, y, size * 0.38, size * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  return true;
}

function strokeX(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  ctx.lineWidth = Math.max(2, radius * 0.45);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - radius, y - radius);
  ctx.lineTo(x + radius, y + radius);
  ctx.moveTo(x + radius, y - radius);
  ctx.lineTo(x - radius, y + radius);
  ctx.stroke();
}
