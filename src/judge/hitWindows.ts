import type { ProfileKind } from "../profiles/prefs";
import { getThemeById, type ExperienceMode, type ThemeId } from "../theme/themes";
import type { Judgment } from "../types/score";

export type HitWindowPresetId = "adult" | "kid";

export type HitWindows = {
  /** Maximum |deltaMs| for Perfeito (perfect). */
  readonly perfectMs: number;
  /** Maximum |deltaMs| for Bom (good). */
  readonly goodMs: number;
  /** Maximum |deltaMs| for Ruim (poor). Anything beyond this is Errou (miss). */
  readonly poorMs: number;
};

/**
 * Single Source of Truth for hit-judgment timing windows (in milliseconds)
 * shared across Main Game (Songs), Aprender (Learn), and Treinos (Drills).
 *
 * - Adulto: preserves original 45 ms (Perfeito) / 100 ms (Bom) and adds 160 ms (Ruim).
 * - Infantil: more generous across all three hit tiers for young learners.
 */
export const HIT_WINDOWS: Record<HitWindowPresetId, HitWindows> = {
  adult: {
    perfectMs: 45,
    goodMs: 100,
    poorMs: 160,
  },
  kid: {
    perfectMs: 70,
    goodMs: 135,
    poorMs: 210,
  },
} as const;

export const DEFAULT_HIT_WINDOW_PRESET: HitWindowPresetId = "adult";

export type JudgmentDisplayMeta = {
  readonly label: string;
  readonly floater: string;
  readonly color: string;
};

export const JUDGMENT_DISPLAY: Record<Judgment, JudgmentDisplayMeta> = {
  perfect: {
    label: "Perfeito",
    floater: "PERFEITO",
    color: "#4ade80",
  },
  good: {
    label: "Bom",
    floater: "BOM",
    color: "#fbbf24",
  },
  poor: {
    label: "Ruim",
    floater: "RUIM",
    color: "#fb923c",
  },
  miss: {
    label: "Errou",
    floater: "ERROU",
    color: "#f87171",
  },
} as const;

export function getHitWindows(preset: HitWindowPresetId = DEFAULT_HIT_WINDOW_PRESET): HitWindows {
  return HIT_WINDOWS[preset] ?? HIT_WINDOWS.adult;
}

export function hitWindowPresetForExperienceMode(mode: ExperienceMode): HitWindowPresetId {
  return mode === "kids" ? "kid" : "adult";
}

export function hitWindowPresetForTheme(theme: ThemeId | string): HitWindowPresetId {
  return getThemeById(theme).category === "kids" ? "kid" : "adult";
}

export function hitWindowPresetForKind(kind: ProfileKind): HitWindowPresetId {
  return kind === "kid" ? "kid" : "adult";
}

/**
 * Unified hit-delta classifier shared by Main Game and Training (Junto & Livre).
 * `deltaMs` is real-time AudioContext error in milliseconds (negative = early, positive = late).
 */
export function classifyHitDelta(
  deltaMs: number,
  preset: HitWindowPresetId = DEFAULT_HIT_WINDOW_PRESET,
): Judgment {
  if (!Number.isFinite(deltaMs)) return "miss";
  const abs = Math.abs(deltaMs);
  const windows = getHitWindows(preset);
  if (abs <= windows.perfectMs) return "perfect";
  if (abs <= windows.goodMs) return "good";
  if (abs <= windows.poorMs) return "poor";
  return "miss";
}

export function isHitJudgment(judgment: Judgment): judgment is "perfect" | "good" | "poor" {
  return judgment === "perfect" || judgment === "good" || judgment === "poor";
}
