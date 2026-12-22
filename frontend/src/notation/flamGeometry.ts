/** Standard flam / acciaccatura geometry, shared by Canvas 2D and SVG staff renderers. */

export const FLAM_GRACE_OFFSET_PX = 9;
export const FLAM_GRACE_RADIUS_RATIO = 0.58;

export type FlamPoint = { x: number; y: number };

export type FlamGraceGeometry = {
  mainX: number;
  mainY: number;
  graceX: number;
  graceY: number;
  graceRx: number;
  graceRy: number;
  stemX: number;
  stemTop: number;
  stemBottom: number;
  flag: { x: number; y: number; cx: number; cy: number; tipX: number; tipY: number };
  slash: { x1: number; y1: number; x2: number; y2: number };
  slur: { x1: number; y1: number; cx: number; cy: number; x2: number; y2: number };
};

/**
 * Place a grace note immediately left of the main notehead (about 8–10 px)
 * without overlapping the previous beat.
 */
export function computeFlamGraceGeometry(
  mainX: number,
  mainY: number,
  mainRadius: number,
  options?: { offsetPx?: number; stemHeight?: number },
): FlamGraceGeometry {
  const radius = Math.max(3.2, mainRadius);
  const offset = options?.offsetPx ?? FLAM_GRACE_OFFSET_PX;
  const graceRx = radius * FLAM_GRACE_RADIUS_RATIO;
  const graceRy = graceRx * 0.76;
  const graceX = mainX - offset;
  const graceY = mainY;
  const stemX = graceX + graceRx * 0.82;
  const stemHeight = options?.stemHeight ?? radius * 3.45;
  const stemTop = graceY - stemHeight;
  const stemBottom = graceY - graceRy * 0.15;
  const flag = {
    x: stemX,
    y: stemTop,
    cx: stemX + graceRx * 1.55,
    cy: stemTop + stemHeight * 0.28,
    tipX: stemX + graceRx * 0.35,
    tipY: stemTop + stemHeight * 0.52,
  };
  const slash = {
    x1: stemX - graceRx * 1.15,
    y1: stemTop + stemHeight * 0.48,
    x2: stemX + graceRx * 1.55,
    y2: stemTop + stemHeight * 0.04,
  };
  const slur = {
    x1: graceX + graceRx * 0.2,
    y1: graceY + graceRy + 1.2,
    cx: (graceX + mainX) / 2,
    cy: Math.max(graceY, mainY) + graceRy + radius * 0.85,
    x2: mainX - radius * 0.55,
    y2: mainY + graceRy + 0.6,
  };
  return {
    mainX,
    mainY,
    graceX,
    graceY,
    graceRx,
    graceRy,
    stemX,
    stemTop,
    stemBottom,
    flag,
    slash,
    slur,
  };
}

export function flamGraceHasSlashAndSlur(geometry: FlamGraceGeometry): boolean {
  const slashLen = Math.hypot(geometry.slash.x2 - geometry.slash.x1, geometry.slash.y2 - geometry.slash.y1);
  const slurSpan = Math.abs(geometry.slur.x2 - geometry.slur.x1);
  return slashLen > 2 && slurSpan > 2 && geometry.graceRx < Math.abs(geometry.mainX - geometry.graceX);
}
