import { SHEET_MEASURE_W } from "./geometry";

/** Standard flam / acciaccatura geometry, shared by Canvas 2D and SVG staff renderers. */

export const FLAM_GRACE_OFFSET_PX = 10;
export const FLAM_GRACE_RADIUS_RATIO = 0.56;
/** Minimum center-to-center distance between a flam note and its preceding neighbor. */
export const FLAM_MIN_NEIGHBOR_GAP_PX = 30;
export const FLAM_MAX_MEASURE_W = 540;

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

export type FlamSpacingNote = {
  t: number;
  piece?: string;
  graceHand?: string | null;
};

/**
 * Place a grace note cleanly left of the main notehead (8–10 px) with a mini notehead
 * (55–60% radius), thin upward stem, eighth flag crossed by a diagonal slash, and a
 * visible curved slur connecting the grace note to the main note.
 */
export function computeFlamGraceGeometry(
  mainX: number,
  mainY: number,
  mainRadius: number,
  options?: { offsetPx?: number; stemHeight?: number; cymbal?: boolean },
): FlamGraceGeometry {
  const radius = Math.max(3.2, mainRadius);
  const offset = options?.offsetPx ?? FLAM_GRACE_OFFSET_PX;
  const cymbal = Boolean(options?.cymbal);
  const graceRx = radius * FLAM_GRACE_RADIUS_RATIO;
  const graceRy = graceRx * 0.76;
  const graceX = mainX - offset;
  const graceY = mainY;
  const stemX = graceX + graceRx * (cymbal ? 0.68 : 0.78);
  const stemHeight = options?.stemHeight ?? radius * (cymbal ? 2.85 : 2.6);
  const stemTop = graceY - stemHeight;
  const stemBottom = graceY - (cymbal ? graceRx * 0.6 : graceRy * 0.2);
  const flag = {
    x: stemX,
    y: stemTop,
    cx: stemX + graceRx * (cymbal ? 1.55 : 1.85),
    cy: stemTop + stemHeight * 0.18,
    tipX: stemX + graceRx * (cymbal ? 1.05 : 1.25),
    tipY: stemTop + stemHeight * 0.44,
  };
  const slash = {
    x1: stemX - graceRx * (cymbal ? 0.85 : 0.95),
    y1: stemTop + stemHeight * 0.42,
    x2: stemX + graceRx * (cymbal ? 1.25 : 1.65),
    y2: stemTop + stemHeight * 0.05,
  };
  const slur = cymbal
    ? {
        x1: graceX + graceRx * 0.05,
        y1: graceY + graceRx * 1.3,
        cx: (graceX + mainX) * 0.5 + 0.5,
        cy: Math.max(graceY, mainY) + graceRx * 1.3 + radius * 1.9,
        x2: mainX + radius * 0.08,
        y2: mainY + graceRx * 1.5,
      }
    : {
        x1: graceX + graceRx * 0.15,
        y1: graceY + graceRy + 2.2,
        cx: (graceX + mainX) * 0.5,
        cy: Math.max(graceY, mainY) + graceRy + radius * 1.5,
        x2: mainX - radius * 0.3,
        y2: mainY + graceRy + 2.3,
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
  const slurDepth = geometry.slur.cy - Math.max(geometry.slur.y1, geometry.slur.y2);
  return slashLen > 2 && slurSpan > 2 && slurDepth > 2 && geometry.graceRx < Math.abs(geometry.mainX - geometry.graceX);
}

/**
 * Computes the printed measure width required so every flam in `notes` has clear separation
 * from both its own main notehead and any preceding note (including consecutive 16th-note flams).
 */
export function measureWidthForNotes(
  notes: readonly FlamSpacingNote[],
  beatsPerBar: number,
  baseWidth = SHEET_MEASURE_W,
): number {
  const hasFlam = notes.some((note) => Boolean(note.graceHand) && note.piece !== "kick");
  if (!hasFlam) return baseWidth;

  const span = Math.max(1, beatsPerBar);
  // Deduplicate beat slots to inspect horizontal neighbor spacing between distinct musical positions.
  const slots = new Map<number, { t: number; hasFlam: boolean }>();
  for (const note of notes) {
    const key = Math.round(note.t * 96);
    const isFlam = Boolean(note.graceHand) && note.piece !== "kick";
    const existing = slots.get(key);
    if (existing) {
      if (isFlam) existing.hasFlam = true;
    } else {
      slots.set(key, { t: note.t, hasFlam: isFlam });
    }
  }
  const ordered = [...slots.values()].sort((a, b) => a.t - b.t);
  let requiredUsable = 0;
  for (let i = 1; i < ordered.length; i++) {
    const current = ordered[i]!;
    const prev = ordered[i - 1]!;
    if (!current.hasFlam) continue;
    const dt = current.t - prev.t;
    if (dt <= 1e-4) continue;
    requiredUsable = Math.max(requiredUsable, (FLAM_MIN_NEIGHBOR_GAP_PX * span) / dt);
  }
  // `noteX` uses 36px left margin + 24px right margin = 60px non-beat width.
  const needed = Math.ceil(requiredUsable + 60);
  return Math.min(FLAM_MAX_MEASURE_W, Math.max(baseWidth, needed));
}

/** Uniform measure width across all bars in a score so systems stay vertically aligned. */
export function scoreMeasureWidth(
  bars: readonly { notes: readonly FlamSpacingNote[] }[],
  beatsPerBar: number,
  baseWidth = SHEET_MEASURE_W,
): number {
  let width = baseWidth;
  for (const bar of bars) {
    width = Math.max(width, measureWidthForNotes(bar.notes, beatsPerBar, baseWidth));
  }
  return width;
}
