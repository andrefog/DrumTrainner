import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import type { PieceId } from "../types/score";
import { DrumPieceIcon } from "../ui/DrumPieceIcon";

const images = new Map<string, HTMLImageElement>();

/** Same SVG the dock renders, with the namespace an Image needs. */
export function drumPieceSvgMarkup(piece: PieceId, color: string): string {
  if (typeof document === "undefined") return "";
  const host = document.createElement("div");
  const root = createRoot(host);
  flushSync(() => {
    root.render(createElement(DrumPieceIcon, { piece, color, size: 96, decorative: true }));
  });
  const raw = host.querySelector("svg")?.outerHTML ?? "";
  root.unmount();
  return raw.includes("xmlns=") ? raw : raw.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ');
}

/**
 * Raster of the dock icon for this piece and color.
 * Null until the image has decoded; the next frame draws it.
 */
export function pieceIconImage(piece: PieceId, color: string): HTMLImageElement | null {
  if (typeof Image === "undefined" || typeof document === "undefined") return null;
  const key = `${piece}|${color.toLowerCase()}`;
  let image = images.get(key);
  if (!image) {
    const markup = drumPieceSvgMarkup(piece, color);
    if (!markup) return null;
    image = new Image();
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
    images.set(key, image);
  }
  return image.complete && image.naturalWidth > 0 ? image : null;
}

/**
 * Icon sitting on a traveling note pad.
 * Square, large enough to read, and no wider than the lane so it does not spill.
 */
export function noteIconSize(padW: number, padH: number, laneLimit: number): number {
  const room = Math.max(12, laneLimit);
  return Math.min(room, Math.max(padH, 16), Math.max(padW, 16));
}

/** Left-gutter box. Stays clear of the hit line and of the notes traveling past it. */
export function laneIconLayout(hitX: number, rowH: number): { cx: number; size: number } {
  const room = Math.max(12, hitX - 12);
  const size = Math.min(56, Math.max(12, rowH * 0.86), room);
  return { cx: 6 + size / 2, size };
}

/** Pre-warm rasterized SVG icons outside requestAnimationFrame so playback frames never stall on flushSync. */
export function prewarmPieceIcons(pieces: readonly PieceId[], colors: Record<PieceId, string>, dimColor?: string) {
  for (const piece of pieces) {
    const id = piece === "hihat_pedal" ? "hihat_closed" : piece;
    pieceIconImage(id, colors[piece]);
    if (dimColor) pieceIconImage(id, dimColor);
  }
}

/** Draw one dock icon. `alpha` fades a disabled piece with its notes. */
export function drawDrumPieceIcon(
  ctx: CanvasRenderingContext2D,
  piece: PieceId,
  color: string,
  x: number,
  y: number,
  size: number,
  alpha = 1,
) {
  const image = pieceIconImage(piece, color);
  if (!image || !(size > 0)) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.drawImage(image, x - size / 2, y - size / 2, size, size);
  ctx.restore();
}
