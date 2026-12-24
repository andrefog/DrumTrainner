import { getThemeById, type ThemeId } from "../theme/themes";

/** Colors for the highway sky and lane tints. Derived directly from `ThemeDefinition` at 60 FPS. */
export type StagePalette = {
  skyTop: string;
  /** Optional middle stop so a three-color sky can match the stage frame. */
  skyMid: string | null;
  skyBottom: string;
  /** Soft wash behind the lanes when defined by the theme. */
  roadVeil: string | null;
  /** 3D lane wash. Kept faint so the glow stays on the notes and the hit pads. */
  laneAlpha: number;
  dimLaneAlpha: number;
  /** 2D row wash. Stronger than the 3D veil so each row still reads. */
  rowAlpha: number;
  grid: string;
  barLine: string;
  edge: string;
  decor: boolean;
  /** Neutral a faded note mixes toward, so the fade still reads on this sky. */
  dimToward: string;
};

export function stagePalette(theme: ThemeId | string): StagePalette {
  const def = getThemeById(theme);
  const hw = def.highway;
  return {
    skyTop: hw.skyTop,
    skyMid: hw.skyMid,
    skyBottom: hw.skyBottom,
    roadVeil: hw.roadVeil,
    laneAlpha: hw.laneAlpha,
    dimLaneAlpha: hw.dimLaneAlpha,
    rowAlpha: hw.rowAlpha,
    grid: "rgba(255,255,255,0.16)",
    barLine: def.category === "kids" ? "rgba(255, 241, 168, 0.35)" : hw.hitLine,
    edge: hw.laneDivider,
    decor: def.category === "kids",
    dimToward: hw.dimToward,
  };
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const match = /^#([0-9a-f]{6})$/.exec(hex.trim().toLowerCase());
  if (!match) return null;
  const value = Number.parseInt(match[1], 16);
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
}

export function rgba(hex: string, alpha: number): string {
  const rgb = hexToRgb(hex);
  const a = Math.min(1, Math.max(0, alpha));
  if (!rgb) return `rgba(148, 163, 184, ${a})`;
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${a})`;
}

/** Darken a piece color. `amount` 0.35 is about 35% less brightness. */
export function darkenHex(hex: string, amount = 0.35): string {
  return mixHex(hex, "#000000", amount);
}

/** Mix `hex` toward `toward`. `amount` 0 keeps `hex`; 1 is `toward`. */
export function mixHex(hex: string, toward: string, amount: number): string {
  const from = hexToRgb(hex);
  const to = hexToRgb(toward);
  if (!from || !to) return hex;
  const t = Math.min(1, Math.max(0, amount));
  const channel = (a: number, b: number) => Math.round(a + (b - a) * t).toString(16).padStart(2, "0");
  return `#${channel(from.r, to.r)}${channel(from.g, to.g)}${channel(from.b, to.b)}`;
}

/**
 * True when a point is outside the highway bed.
 * Decorations use this so they never sit on a note.
 */
export function decorationClearsRoad(
  x: number,
  y: number,
  roadLeft: number,
  roadRight: number,
  topY: number,
  bottomY: number,
): boolean {
  if (y < topY - 6 || y > bottomY + 8) return true;
  return x < roadLeft - 14 || x > roadRight + 14;
}

/**
 * Upper-left sky holds the mascot and the score.
 * A mark there would crowd that text, so it stays out.
 */
export function decorationClearsHud(x: number, y: number, width: number, height: number): boolean {
  return x > width * 0.36 || y > height * 0.55;
}

/** True when a mark and its padding stay off the road. */
export function markClearsRoad(
  x: number,
  y: number,
  pad: number,
  roadLeft: number,
  roadRight: number,
  topY: number,
  bottomY: number,
): boolean {
  const reach = Math.max(0, pad);
  return (
    decorationClearsRoad(x - reach, y, roadLeft, roadRight, topY, bottomY) &&
    decorationClearsRoad(x + reach, y, roadLeft, roadRight, topY, bottomY) &&
    decorationClearsRoad(x, y - reach * 0.65, roadLeft, roadRight, topY, bottomY) &&
    decorationClearsRoad(x, y + reach * 0.65, roadLeft, roadRight, topY, bottomY)
  );
}
