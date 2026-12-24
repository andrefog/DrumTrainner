import { createContext, useContext } from "react";
import { DEFAULT_THEME_ID, getThemeById } from "./themeRegistry";
import type { ExperienceMode, ThemeDefinition, ThemeId } from "./types";

export type ThemeContextValue = {
  /** Active `ThemeDefinition` currently applied (reflects hover preview when active). */
  theme: ThemeDefinition;
  /** Active effective theme ID (`previewThemeId ?? committedThemeId`). */
  themeId: ThemeId;
  /** Committed (saved) theme ID, unaffected by temporary hover previews. */
  committedThemeId: ThemeId;
  /** Temporary hover/focus preview theme ID, or `null` when idle. */
  previewThemeId: ThemeId | null;
  experienceMode: ExperienceMode;
  /** Apply or clear a temporary visual preview on `:root` without persisting to storage. */
  setPreviewTheme: (id: ThemeId | null) => void;
};

const NOOP_PREVIEW = () => {};

const DEFAULT_CONTEXT: ThemeContextValue = {
  theme: getThemeById(DEFAULT_THEME_ID),
  themeId: DEFAULT_THEME_ID,
  committedThemeId: DEFAULT_THEME_ID,
  previewThemeId: null,
  experienceMode: "kids",
  setPreviewTheme: NOOP_PREVIEW,
};

export const ThemeContext = createContext<ThemeContextValue>(DEFAULT_CONTEXT);

/**
 * Exposes the active `ThemeDefinition`, `themeId`, `experienceMode`, and temporary preview control
 * directly from memory (zero `getComputedStyle()` overhead).
 */
export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
