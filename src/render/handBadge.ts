import { formatHandLabel, HAND_VISUAL_COLORS, isFootPiece, resolveDisplayHand } from "../notation/sticking";
import type { Hand, PieceId } from "../types/score";

/**
 * Draws a crisp, high-contrast sticking badge (R/L or D/E) on Canvas2D notes
 * in both 2D (Melodics) and 3D (Rock Band) gameplay modes.
 * Zero DOM overhead; scales smoothly with perspective depth in 3D.
 */
export function drawHandBadge(
  ctx: CanvasRenderingContext2D,
  input: {
    piece: PieceId;
    hand?: Hand;
    isAuto: boolean;
    x: number;
    y: number;
    size: number;
    universal: boolean;
    leftHanded?: boolean;
    locale?: string;
    isInfantil: boolean;
    alpha?: number;
  },
) {
  const { piece, hand, isAuto, x, y, size, universal, leftHanded = false, locale = "pt-BR", isInfantil, alpha = 1 } = input;
  if (!hand || isFootPiece(piece) || size < 10) return;

  const displayHand = resolveDisplayHand(hand, leftHanded);
  const label = formatHandLabel(hand, { useUniversalNotation: universal, leftHanded, locale });
  const colors = HAND_VISUAL_COLORS[displayHand];
  const r = Math.max(3, size * 0.28);
  const half = size / 2;

  ctx.save();
  ctx.globalAlpha = (isAuto ? 0.84 : 1) * alpha;

  // Rounded pill background
  ctx.beginPath();
  ctx.roundRect(x - half, y - half, size, size, r);
  ctx.fillStyle = colors.bg;
  ctx.fill();

  // Crisp border (cartoon ink in Infantil, high-contrast white in Dark/Light; dashed for Auto)
  ctx.lineWidth = isInfantil ? Math.max(1.4, size * 0.09) : Math.max(1.1, size * 0.075);
  ctx.strokeStyle = isInfantil ? "#1E1B2E" : "#FFFFFF";
  if (isAuto) ctx.setLineDash([2.5, 2]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Centered sticking letter
  const fontSize = Math.max(8, Math.round(size * 0.62));
  const family = isInfantil
    ? '"Fredoka", system-ui, sans-serif'
    : 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  ctx.font = `${isAuto ? "italic " : ""}900 ${fontSize}px ${family}`;
  ctx.fillStyle = colors.text;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, x, y + 0.5);

  ctx.restore();
}
