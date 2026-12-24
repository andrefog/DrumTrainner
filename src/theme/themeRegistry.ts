import { KIDS_PINK_POP_THEME } from "./presets/kidsPinkPop";
import { KIDS_SKY_THEME } from "./presets/kidsSky";
import { STUDIO_DARK_THEME } from "./presets/studioDark";
import { STUDIO_LIGHT_THEME } from "./presets/studioLight";
import type { ExperienceMode, LegacyThemeId, ThemeCategory, ThemeDefinition, ThemeId } from "./types";

export const DEFAULT_THEME_ID: ThemeId = "kids-sky";

/**
 * Central Theme Registry — Single Source of Truth for all themes in DrumTrainner.
 * To add a new theme, create a `ThemeDefinition` file in `src/theme/presets/` and register it here.
 */
export const THEME_REGISTRY: Record<ThemeId, ThemeDefinition> = {
  "kids-sky": KIDS_SKY_THEME,
  "kids-pink-pop": KIDS_PINK_POP_THEME,
  "studio-dark": STUDIO_DARK_THEME,
  "studio-light": STUDIO_LIGHT_THEME,
};

const ALL_THEMES: readonly ThemeDefinition[] = Object.values(THEME_REGISTRY);

export const THEME_IDS: readonly ThemeId[] = ALL_THEMES.map((t) => t.id);

const LEGACY_TO_THEME_ID: Record<LegacyThemeId, ThemeId> = {
  infantil: "kids-sky",
  escuro: "studio-dark",
  claro: "studio-light",
};

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(THEME_REGISTRY, value);
}

export function isLegacyThemeId(value: unknown): value is LegacyThemeId {
  return value === "infantil" || value === "escuro" || value === "claro";
}

export function defaultThemeForExperienceMode(mode: ExperienceMode): ThemeId {
  return mode === "kids" ? "kids-sky" : "studio-light";
}

/**
 * Resolves a modern `ThemeId` or legacy alias (`infantil`, `escuro`, `claro`) safely.
 * Unknown/removed theme IDs always fall back to `fallback` (default `"kids-sky"`).
 */
export function resolveThemeId(value: unknown, fallback: ThemeId = DEFAULT_THEME_ID): ThemeId {
  if (isThemeId(value)) return value;
  if (isLegacyThemeId(value)) return LEGACY_TO_THEME_ID[value];
  return fallback;
}

/** Returns the full `ThemeDefinition` for any ID (or safe default fallback, never throws). */
export function getThemeById(id: string | null | undefined): ThemeDefinition {
  return THEME_REGISTRY[resolveThemeId(id)];
}

export function getAllThemes(): readonly ThemeDefinition[] {
  return ALL_THEMES;
}

export function getThemesByCategory(category: ThemeCategory): readonly ThemeDefinition[] {
  return ALL_THEMES.filter((t) => t.category === category);
}

/**
 * Pure backwards-compatible migration from legacy profile storage (`kind` + `prefs.theme`)
 * into decoupled `{ experienceMode, themeId }`:
 * - Legacy kids (`infantil` / `kind: "kid"`) -> `{ experienceMode: "kids", themeId: "kids-sky" }`
 * - Legacy dark (`escuro`) -> `{ experienceMode: "adult", themeId: "studio-dark" }`
 * - Legacy light (`claro`) -> `{ experienceMode: "adult", themeId: "studio-light" }`
 * - Modern profiles preserve independent `experienceMode` and `themeId` (e.g. kids + Rosinha Pop or adult + Céu Divertido).
 */
export function migrateLegacyProfileTheme(input: {
  experienceMode?: unknown;
  kind?: unknown;
  themeId?: unknown;
  legacyTheme?: unknown;
}): { experienceMode: ExperienceMode; themeId: ThemeId } {
  let experienceMode: ExperienceMode;
  if (input.experienceMode === "kids" || input.experienceMode === "adult") {
    experienceMode = input.experienceMode;
  } else if (input.kind === "adult") {
    experienceMode = "adult";
  } else if (input.kind === "kid") {
    experienceMode = "kids";
  } else if (input.legacyTheme === "escuro" || input.legacyTheme === "claro") {
    experienceMode = "adult";
  } else {
    experienceMode = "kids";
  }

  const fallback =
    experienceMode === "kids"
      ? "kids-sky"
      : input.legacyTheme === "claro"
        ? "studio-light"
        : "studio-dark";

  const candidate = input.themeId ?? input.legacyTheme;
  const themeId = resolveThemeId(candidate, fallback);

  return { experienceMode, themeId };
}
