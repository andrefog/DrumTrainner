import { describe, expect, it } from "vitest";
import {
  AVATAR_DEFAULT_SIDE_MARGIN,
  AVATAR_DEFAULT_TOP_MARGIN,
  AVATAR_NORMALIZED_SIZE,
  computeAvatarFraming,
  findOpaqueBounds,
} from "./avatarFraming";

describe("avatarFraming normalizer", () => {
  it("detects tight non-transparent bounding box ignoring low-alpha noise", () => {
    const w = 10;
    const h = 10;
    const rgba = new Uint8ClampedArray(w * h * 4);
    // Faint dust pixel at (0, 0) with alpha 8 (below threshold 12)
    rgba[3] = 8;
    // Opaque character pixels from (2, 3) to (7, 9)
    for (let y = 3; y <= 9; y++) {
      for (let x = 2; x <= 7; x++) {
        rgba[(y * w + x) * 4 + 3] = 255;
      }
    }

    expect(findOpaqueBounds(rgba, w, h)).toEqual({
      minX: 2,
      minY: 3,
      maxX: 7,
      maxY: 9,
      width: 6,
      height: 7,
    });
  });

  it("returns null for fully transparent images", () => {
    const rgba = new Uint8ClampedArray(4 * 4 * 4);
    expect(findOpaqueBounds(rgba, 4, 4)).toBeNull();
  });

  it("produces identical bottom-anchored 1:1 framing with >= 16% top and side margins for tight and padded inputs", () => {
    // Tight-cropped portrait like original daddy-normal (359x400, 0% margins)
    const tightFraming = computeAvatarFraming({
      minX: 0,
      minY: 0,
      maxX: 358,
      maxY: 399,
      width: 359,
      height: 400,
    });

    // Loosely padded portrait like filipe-normal (302x336 inside 400x400)
    const paddedFraming = computeAvatarFraming({
      minX: 68,
      minY: 47,
      maxX: 369,
      maxY: 382,
      width: 302,
      height: 336,
    });

    for (const framing of [tightFraming, paddedFraming]) {
      expect(framing.canvasSize).toBe(AVATAR_NORMALIZED_SIZE);
      expect(framing.leftMarginRatio).toBeGreaterThanOrEqual(AVATAR_DEFAULT_SIDE_MARGIN - 0.005);
      expect(framing.rightMarginRatio).toBeGreaterThanOrEqual(AVATAR_DEFAULT_SIDE_MARGIN - 0.005);
      expect(framing.topMarginRatio).toBeGreaterThanOrEqual(AVATAR_DEFAULT_TOP_MARGIN - 0.005);
      expect(framing.bottomMarginRatio).toBe(0);
      expect(framing.destY + framing.drawHeight).toBe(AVATAR_NORMALIZED_SIZE);
    }

    // Both characters land on the exact same width & height inside the 400x400 square
    expect(tightFraming.drawWidth).toBe(paddedFraming.drawWidth);
    expect(Math.abs(tightFraming.drawHeight - paddedFraming.drawHeight)).toBeLessThanOrEqual(2);
  });
});
