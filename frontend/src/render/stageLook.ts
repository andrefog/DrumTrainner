import type { ThemeId } from "../theme/themes";

/** Colors for the highway sky and lane tints. Drawing only. */
export type StagePalette = {
  skyTop: string;
  /** Optional middle stop so a three-color sky can match the stage frame. */
  skyMid: string | null;
  skyBottom: string;
  /** Soft wash behind the lanes on Claro. Dark and Infantil leave the sky open. */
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

const PALETTES: Record<ThemeId, StagePalette> = {
  escuro: {
    skyTop: "#121826",
    skyMid: "#161c2c",
    skyBottom: "#1b2436",
    roadVeil: null,
    laneAlpha: 0.08,
    dimLaneAlpha: 0.03,
    rowAlpha: 0.22,
    grid: "rgba(255,255,255,0.16)",
    barLine: "rgba(125, 211, 252, 0.28)",
    edge: "rgba(255,255,255,0.16)",
    decor: false,
    dimToward: "#9aa3b5",
  },
  claro: {
    skyTop: "#66758a",
    skyMid: null,
    skyBottom: "#46556a",
    roadVeil: "rgba(28, 39, 54, 0.22)",
    laneAlpha: 0.12,
    dimLaneAlpha: 0.04,
    rowAlpha: 0.26,
    grid: "rgba(255,255,255,0.16)",
    barLine: "rgba(224, 242, 254, 0.42)",
    edge: "rgba(255,255,255,0.22)",
    decor: false,
    dimToward: "#d5dbe3",
  },
  infantil: {
    skyTop: "#5B7CFA",
    skyMid: "#8668EB",
    skyBottom: "#B89CFF",
    roadVeil: null,
    laneAlpha: 0.09,
    dimLaneAlpha: 0.03,
    rowAlpha: 0.28,
    grid: "rgba(255,255,255,0.16)",
    barLine: "rgba(255, 241, 168, 0.35)",
    edge: "rgba(255,255,255,0.16)",
    decor: true,
    dimToward: "#ddd6f0",
  },
};

export function stagePalette(theme: ThemeId): StagePalette {
  return PALETTES[theme];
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
