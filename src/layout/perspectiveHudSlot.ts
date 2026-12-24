import type { HighwayTrapezoid } from "../render/arcadePads";

/**
 * Analytical free-space constants for the 3D perspective HUD block (Mascot + Bar + Combo/Score).
 * Fits inside the free upper-left (or symmetric upper-right) sky triangle beside the slanted 3D rail,
 * guaranteeing zero overlap with the 3D highway and zero horizontal compression of P0.
 */
export const HUD_SLOT_MIN_WIDTH = 112;
export const HUD_SLOT_MAX_WIDTH = 240;
export const HUD_SLOT_SAFETY_GAP = 14;
export const HUD_SLOT_PAD_X = 12;
export const HUD_SLOT_PAD_Y = 8;
export const HUD_SLOT_BOTTOM_PAD = 16;
export const HUD_SLOT_MASCOT_ASPECT = 1.0; // Square mascot art (W x W) at top of slot
export const HUD_SLOT_TOTAL_ASPECT = 1.46; // Full block height H / W (mascot + progress bar + combo + score)
export const HUD_SLOT_FOOTER_WIDTH_RATIO = 0.9; // Centered bar/combo sub-block width relative to W

export type PerspectiveHudPlacement = "perspective-corner" | "edge-dock";
export type PerspectiveHudSide = "left" | "right";

export type SlantedEdge = {
  xTop: number;
  yTop: number;
  xBot: number;
  yBot: number;
};

export type PerspectiveHudSlotInput = {
  /** Projected 3D highway trapezoid from `getHighwayTrapezoid` (single source of truth). */
  trapezoid: HighwayTrapezoid;
  /** Full CSS pixel width of the 3D stage container. */
  stageWidth: number;
  /** Full CSS pixel height of the 3D stage container. */
  stageHeight: number;
  /** Which upper corner to compute ("left" default, or symmetric "right"). */
  side?: PerspectiveHudSide;
  /** Horizontal inset from the stage outer edge (px). */
  padX?: number;
  /** Vertical inset from the stage top edge (px). */
  padY?: number;
  /** Minimum clearance (px) between any point of the HUD block and the slanted track rail. */
  safetyGap?: number;
  /** Mascot sub-block height / width ratio (default 1.0). */
  mascotAspect?: number;
  /** Full HUD block (mascot + bar + combo/score) height / width ratio (default 1.46). */
  aspectRatio?: number;
  /** Centered lower bar/combo sub-block width relative to W (default 0.90). */
  footerWidthRatio?: number;
  /** Minimum legible HUD width before degrading to `edge-dock` (default 112px). */
  minWidth?: number;
  /** Maximum HUD width cap for large/ultrawide displays (default 240px). */
  maxWidth?: number;
};

export type PerspectiveHudSlot = {
  /** `"perspective-corner"` when the full proportional mascot HUD fits cleanly; `"edge-dock"` otherwise. */
  placement: PerspectiveHudPlacement;
  side: PerspectiveHudSide;
  /** CSS `left` offset inside the stage container (px). */
  left: number;
  /** CSS `top` offset inside the stage container (px). */
  top: number;
  /** Allocated HUD container width (px). 0 when degraded to `edge-dock`. */
  width: number;
  /** Total HUD container height (`Math.round(width * aspectRatio)`), 0 when degraded. */
  height: number;
  /** Raw analytical max width before clamping against `minWidth`/`maxWidth` (useful for telemetry/tests). */
  rawMaxWidth: number;
  /** Positive rail slope `k = (xTop - xBot) / (yBot - yTop)` in left-mirror coordinates. */
  slopeK: number;
  /** Exact collision-check coordinates for verification/debugging. */
  bounds: {
    mascotRightX: number;
    mascotBottomY: number;
    footerRightX: number;
    footerBottomY: number;
  };
};

/**
 * Exact X coordinate of the slanted left rail at vertical position `y`.
 * For `y < yTop` (above the horizon), stays conservatively bounded at `xTop`.
 */
export function highwayLeftEdgeX(edge: SlantedEdge, y: number): number {
  const spanY = edge.yBot - edge.yTop;
  if (spanY <= 0) return edge.xBot;
  const k = (edge.xTop - edge.xBot) / spanY;
  const dy = Math.max(0, y - edge.yTop);
  return edge.xTop - k * dy;
}

/**
 * Analytically computes the largest proportional HUD width `W` that fits in the free upper triangle
 * beside the slanted 3D highway rail with zero overlap:
 *
 *   k = (xTop - xBot) / (yBot - yTop)
 *   x_edge(y) = xTop - k * (y - yTop)
 *
 * Enforces `x <= x_edge(y) - safetyGap` for BOTH:
 *   1. Mascot sub-block bottom-right: `(padX + W, padY + mascotAspect * W)`
 *   2. Centered bar/combo sub-block bottom-right: `(padX + f * W, padY + aspectRatio * W)`
 *      where `f = 0.5 + footerWidthRatio / 2`
 *   3. Top-right corner against horizon bound `xTop - safetyGap`, plus available stage height.
 */
export function computePerspectiveHudSlot(input: PerspectiveHudSlotInput): PerspectiveHudSlot {
  const side: PerspectiveHudSide = input.side ?? "left";
  const padX = input.padX ?? HUD_SLOT_PAD_X;
  const padY = input.padY ?? HUD_SLOT_PAD_Y;
  const safetyGap = input.safetyGap ?? HUD_SLOT_SAFETY_GAP;
  const mascotAspect = input.mascotAspect ?? HUD_SLOT_MASCOT_ASPECT;
  const aspectRatio = Math.max(mascotAspect, input.aspectRatio ?? HUD_SLOT_TOTAL_ASPECT);
  const footerWidthRatio = Math.max(0.2, Math.min(1, input.footerWidthRatio ?? HUD_SLOT_FOOTER_WIDTH_RATIO));
  const minWidth = input.minWidth ?? HUD_SLOT_MIN_WIDTH;
  const maxWidth = input.maxWidth ?? HUD_SLOT_MAX_WIDTH;

  const stageWidth = Math.max(0, input.stageWidth);
  const stageHeight = Math.max(0, input.stageHeight);

  // Mirror right-side coordinates into the exact same left-edge frame for symmetric math.
  const edge: SlantedEdge =
    side === "left"
      ? {
          xTop: input.trapezoid.topLeft.x,
          yTop: input.trapezoid.topLeft.y,
          xBot: input.trapezoid.bottomLeft.x,
          yBot: input.trapezoid.bottomLeft.y,
        }
      : {
          xTop: stageWidth - input.trapezoid.topRight.x,
          yTop: input.trapezoid.topRight.y,
          xBot: stageWidth - input.trapezoid.bottomRight.x,
          yBot: input.trapezoid.bottomRight.y,
        };

  const spanY = edge.yBot - edge.yTop;
  if (stageWidth <= 0 || stageHeight <= 0 || spanY <= 0) {
    return emptySlot(side, padX, padY, 0, 0);
  }

  const k = Math.max(0, (edge.xTop - edge.xBot) / spanY);
  const horizonCap = edge.xTop - padX - safetyGap;
  const slantedNumerator = edge.xTop + k * (edge.yTop - padY) - padX - safetyGap;

  // Sub-block 1: Mascot (width = W, bottom at padY + mascotAspect * W)
  const wMascot = slantedNumerator / (1 + k * mascotAspect);

  // Sub-block 2: Centered lower bar + combo/score (right edge at padX + f * W, bottom at padY + aspectRatio * W)
  const footerRightFactor = 0.5 + footerWidthRatio / 2;
  const wFooter = slantedNumerator / (footerRightFactor + k * aspectRatio);

  // Vertical fit inside the stage container
  const wHeight = (stageHeight - padY - HUD_SLOT_BOTTOM_PAD) / aspectRatio;

  const rawMaxWidth = Math.max(0, Math.min(horizonCap, wMascot, wFooter, wHeight));
  const clampedWidth = Math.min(maxWidth, Math.floor(rawMaxWidth));

  if (clampedWidth < minWidth) {
    return emptySlot(side, padX, padY, rawMaxWidth, k);
  }

  const height = Math.round(clampedWidth * aspectRatio);
  const left = side === "left" ? padX : Math.max(padX, stageWidth - padX - clampedWidth);

  const mascotRightX = padX + clampedWidth;
  const mascotBottomY = padY + clampedWidth * mascotAspect;
  const footerRightX = padX + clampedWidth * footerRightFactor;
  const footerBottomY = padY + clampedWidth * aspectRatio;

  return {
    placement: "perspective-corner",
    side,
    left,
    top: padY,
    width: clampedWidth,
    height,
    rawMaxWidth,
    slopeK: k,
    bounds: {
      mascotRightX,
      mascotBottomY,
      footerRightX,
      footerBottomY,
    },
  };
}

function emptySlot(
  side: PerspectiveHudSide,
  padX: number,
  padY: number,
  rawMaxWidth: number,
  slopeK: number,
): PerspectiveHudSlot {
  return {
    placement: "edge-dock",
    side,
    left: padX,
    top: padY,
    width: 0,
    height: 0,
    rawMaxWidth,
    slopeK,
    bounds: {
      mascotRightX: padX,
      mascotBottomY: padY,
      footerRightX: padX,
      footerBottomY: padY,
    },
  };
}
