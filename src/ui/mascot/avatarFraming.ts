/**
 * Shared avatar/mascot framing normalizer.
 *
 * Detects the non-transparent pixel bounding box of a character illustration and
 * repositions it inside a square 1:1 canvas anchored at the bottom edge with
 * consistent top & side margins (~15%–18%), eliminating oversized-head ("cabeção")
 * discrepancies across cards, pickers, modals, and gameplay HUDs.
 *
 * Pure geometry helpers (`findOpaqueBounds`, `computeAvatarFraming`) are shared
 * between the browser upload pipeline and the Node asset reprocessing script.
 */

export const AVATAR_NORMALIZED_SIZE = 400;
export const AVATAR_DEFAULT_TOP_MARGIN = 0.16;
export const AVATAR_DEFAULT_SIDE_MARGIN = 0.16;
export const AVATAR_DEFAULT_BOTTOM_MARGIN = 0;
export const AVATAR_DEFAULT_ALPHA_THRESHOLD = 12;

export type PixelBounds = {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
};

export type AvatarFramingOptions = {
  /** Target square canvas width & height in pixels (default 400). */
  canvasSize?: number;
  /** Minimum transparent margin ratio at the top of the canvas (default 0.16). */
  topMargin?: number;
  /** Minimum transparent margin ratio on both left and right sides (default 0.16). */
  sideMargin?: number;
  /** Bottom anchor margin ratio (default 0 = flush with the bottom edge). */
  bottomMargin?: number;
  /** Minimum alpha value (0–255) considered opaque (default 12). */
  alphaThreshold?: number;
};

export type AvatarFramingRect = {
  canvasSize: number;
  sourceX: number;
  sourceY: number;
  sourceWidth: number;
  sourceHeight: number;
  destX: number;
  destY: number;
  drawWidth: number;
  drawHeight: number;
  topMarginRatio: number;
  leftMarginRatio: number;
  rightMarginRatio: number;
  bottomMarginRatio: number;
};

/**
 * Finds the tight bounding box of all pixels with alpha > `alphaThreshold`
 * in an RGBA byte buffer (`width * height * 4`).
 * Returns `null` if the image is completely transparent.
 */
export function findOpaqueBounds(
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  alphaThreshold = AVATAR_DEFAULT_ALPHA_THRESHOLD,
): PixelBounds | null {
  if (width <= 0 || height <= 0) return null;

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    const rowOffset = y * width * 4;
    for (let x = 0; x < width; x++) {
      const alpha = rgba[rowOffset + x * 4 + 3] ?? 0;
      if (alpha > alphaThreshold) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
  };
}

/**
 * Computes the destination square framing rectangle for a character bounding box:
 * - Square `canvasSize × canvasSize`
 * - Horizontally centered with at least `sideMargin` transparent padding on each side
 * - Anchored to the bottom (`bottomMargin`, default 0) with at least `topMargin` on top
 */
export function computeAvatarFraming(
  bounds: PixelBounds,
  options: AvatarFramingOptions = {},
): AvatarFramingRect {
  const canvasSize = Math.max(16, Math.round(options.canvasSize ?? AVATAR_NORMALIZED_SIZE));
  const topMargin = clampRatio(options.topMargin ?? AVATAR_DEFAULT_TOP_MARGIN, 0, 0.45);
  const sideMargin = clampRatio(options.sideMargin ?? AVATAR_DEFAULT_SIDE_MARGIN, 0, 0.45);
  const bottomMargin = clampRatio(options.bottomMargin ?? AVATAR_DEFAULT_BOTTOM_MARGIN, 0, 0.25);

  const availableWidth = Math.max(1, canvasSize * (1 - sideMargin * 2));
  const availableHeight = Math.max(1, canvasSize * (1 - topMargin - bottomMargin));

  const scale = Math.min(availableWidth / bounds.width, availableHeight / bounds.height);
  const drawWidth = Math.max(1, Math.min(canvasSize, Math.round(bounds.width * scale)));
  const drawHeight = Math.max(1, Math.min(canvasSize, Math.round(bounds.height * scale)));

  const bottomOffsetPx = Math.round(canvasSize * bottomMargin);
  const destX = Math.max(0, Math.round((canvasSize - drawWidth) / 2));
  const destY = Math.max(0, canvasSize - bottomOffsetPx - drawHeight);

  return {
    canvasSize,
    sourceX: bounds.minX,
    sourceY: bounds.minY,
    sourceWidth: bounds.width,
    sourceHeight: bounds.height,
    destX,
    destY,
    drawWidth,
    drawHeight,
    topMarginRatio: destY / canvasSize,
    leftMarginRatio: destX / canvasSize,
    rightMarginRatio: (canvasSize - (destX + drawWidth)) / canvasSize,
    bottomMarginRatio: (canvasSize - (destY + drawHeight)) / canvasSize,
  };
}

/**
 * Normalizes an uploaded avatar/mascot image in the browser onto a standardized
 * 1:1 bottom-anchored canvas with ~16% top and side transparent padding.
 */
export async function normalizeAvatarImageBlob(
  file: Blob,
  options: AvatarFramingOptions = {},
): Promise<Blob> {
  const source = await decodeImageSource(file);
  try {
    const srcWidth = source.width;
    const srcHeight = source.height;

    const readCanvas = document.createElement("canvas");
    readCanvas.width = srcWidth;
    readCanvas.height = srcHeight;
    const readCtx = readCanvas.getContext("2d", { willReadFrequently: true });
    if (!readCtx) throw new Error("Canvas 2D context unavailable");
    readCtx.drawImage(source.drawable, 0, 0, srcWidth, srcHeight);

    const imageData = readCtx.getImageData(0, 0, srcWidth, srcHeight);
    const bounds =
      findOpaqueBounds(
        imageData.data,
        srcWidth,
        srcHeight,
        options.alphaThreshold ?? AVATAR_DEFAULT_ALPHA_THRESHOLD,
      ) ?? {
        minX: 0,
        minY: 0,
        maxX: srcWidth - 1,
        maxY: srcHeight - 1,
        width: srcWidth,
        height: srcHeight,
      };

    const framing = computeAvatarFraming(bounds, options);

    const outCanvas = document.createElement("canvas");
    outCanvas.width = framing.canvasSize;
    outCanvas.height = framing.canvasSize;
    const outCtx = outCanvas.getContext("2d");
    if (!outCtx) throw new Error("Canvas 2D context unavailable");

    outCtx.clearRect(0, 0, framing.canvasSize, framing.canvasSize);
    outCtx.imageSmoothingEnabled = true;
    outCtx.imageSmoothingQuality = "high";
    outCtx.drawImage(
      readCanvas,
      framing.sourceX,
      framing.sourceY,
      framing.sourceWidth,
      framing.sourceHeight,
      framing.destX,
      framing.destY,
      framing.drawWidth,
      framing.drawHeight,
    );

    const webpBlob = await canvasToBlob(outCanvas, "image/webp", 0.92);
    if (webpBlob && webpBlob.type === "image/webp") return webpBlob;
    const pngBlob = await canvasToBlob(outCanvas, "image/png");
    if (pngBlob) return pngBlob;
    throw new Error("Failed to encode normalized avatar image");
  } finally {
    source.cleanup();
  }
}

/**
 * Convenience wrapper for future custom avatar upload inputs: normalizes the
 * uploaded image and returns a ready-to-store data URL (WebP with PNG fallback).
 */
export async function normalizeAvatarFileToDataUrl(
  file: Blob,
  options: AvatarFramingOptions = {},
): Promise<string> {
  const blob = await normalizeAvatarImageBlob(file, options);
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read normalized avatar blob"));
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.readAsDataURL(blob);
  });
}

function clampRatio(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality?: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

async function decodeImageSource(file: Blob): Promise<{
  drawable: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(file);
    return {
      drawable: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      cleanup: () => bitmap.close(),
    };
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Failed to decode avatar image"));
      el.src = url;
    });
    return {
      drawable: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      cleanup: () => URL.revokeObjectURL(url),
    };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}
