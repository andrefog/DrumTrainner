import { applyThemeToRoot, themeCssVariables } from "./applyTheme";
import {
  DEFAULT_THEME_ID,
  defaultThemeForExperienceMode,
  getAllThemes,
  getThemeById,
  getThemesByCategory,
  isLegacyThemeId,
  isThemeId,
  migrateLegacyProfileTheme,
  resolveThemeId,
  THEME_IDS,
  THEME_REGISTRY,
} from "./themeRegistry";
import {
  CANONICAL_HIGHWAY_VOICES,
  type ExperienceMode,
  type HighwayVoiceId,
  type LegacyThemeId,
  type ThemeBackdropPattern,
  type ThemeButtonStyle,
  type ThemeCategory,
  type ThemeColorScheme,
  type ThemeDefinition,
  type ThemeId,
  type ThemeMascotFrameStyle,
  type ThemeTokens,
} from "./types";

export {
  applyThemeToRoot,
  CANONICAL_HIGHWAY_VOICES,
  DEFAULT_THEME_ID,
  defaultThemeForExperienceMode,
  getAllThemes,
  getThemeById,
  getThemesByCategory,
  isLegacyThemeId,
  isThemeId,
  migrateLegacyProfileTheme,
  resolveThemeId,
  THEME_IDS,
  THEME_REGISTRY,
  themeCssVariables,
};

export type {
  ExperienceMode,
  HighwayVoiceId,
  LegacyThemeId,
  ThemeBackdropPattern,
  ThemeButtonStyle,
  ThemeCategory,
  ThemeColorScheme,
  ThemeDefinition,
  ThemeId,
  ThemeMascotFrameStyle,
  ThemeTokens,
};

/** Backwards-compatible map of solid WCAG base tokens indexed by `ThemeId`. */
export const THEMES: Record<ThemeId, ThemeTokens> = {
  "kids-sky": THEME_REGISTRY["kids-sky"].legacyTokens,
  "kids-pink-pop": THEME_REGISTRY["kids-pink-pop"].legacyTokens,
  "studio-dark": THEME_REGISTRY["studio-dark"].legacyTokens,
  "studio-light": THEME_REGISTRY["studio-light"].legacyTokens,
};

/** Backwards-compatible PT-BR label map indexed by `ThemeId`. */
export const THEME_LABEL: Record<ThemeId, string> = {
  "kids-sky": THEME_REGISTRY["kids-sky"].label,
  "kids-pink-pop": THEME_REGISTRY["kids-pink-pop"].label,
  "studio-dark": THEME_REGISTRY["studio-dark"].label,
  "studio-light": THEME_REGISTRY["studio-light"].label,
};

export function themeTextPairs(theme: ThemeTokens): { name: string; fg: string; bg: string }[] {
  return [
    { name: "texto", fg: theme.text, bg: theme.bg },
    { name: "texto suave", fg: theme.muted, bg: theme.bg },
    { name: "controle", fg: theme.controlText, bg: theme.control },
    { name: "partitura", fg: theme.sheetInk, bg: theme.sheet },
    { name: "destaque", fg: theme.accent, bg: theme.sheet },
    { name: "play", fg: theme.playText, bg: theme.play },
    { name: "verde", fg: theme.green, bg: theme.bg },
  ];
}

/** Themes that ship animated ambient sky/stage elements (currently only "Céu Divertido"). */
export function themeHasAnimations(themeId: ThemeId): boolean {
  return themeId === "kids-sky";
}

/** Validates a 6-digit hex color string (`#rrggbb`). */
export function isValidHexColor(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

/**
 * Computes accessible paper & ink colors for a custom sheet background hex color.
 * Returns null when `customBgHex` is null or invalid so callers fall back to the active theme.
 */
export function resolveCustomSheetPaper(
  customBgHex: string | null | undefined,
): { bg: string; ink: string; line: string } | null {
  if (!isValidHexColor(customBgHex)) return null;
  const bg = customBgHex.trim().toLowerCase();
  const dark = luminance(bg) < 0.34;
  return {
    bg,
    ink: dark ? "#f1f5f9" : "#10243f",
    line: dark ? "#cbd5e1" : "#334155",
  };
}

/** WCAG contrast ratio. 4.5 is AA for normal text. */
export function contrastRatio(foreground: string, background: string): number {
  const lighter = Math.max(luminance(foreground), luminance(background));
  const darker = Math.min(luminance(foreground), luminance(background));
  return (lighter + 0.05) / (darker + 0.05);
}

function luminance(hex: string): number {
  const value = hex.replace("#", "");
  const channels = [0, 2, 4].map((index) => {
    const channel = Number.parseInt(value.slice(index, index + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}
