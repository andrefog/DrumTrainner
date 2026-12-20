import { createContext, useContext } from "react";
import { DEFAULT_THEME_ID, getThemeById } from "./themeRegistry";
import type { ExperienceMode, ThemeDefinition, ThemeId } from "./types";

export type ThemeContextValue = {
  theme: ThemeDefinition;
  themeId: ThemeId;
  experienceMode: ExperienceMode;
};

const DEFAULT_CONTEXT: ThemeContextValue = {
  theme: getThemeById(DEFAULT_THEME_ID),
  themeId: DEFAULT_THEME_ID,
  experienceMode: "kids",
};

export const ThemeContext = createContext<ThemeContextValue>(DEFAULT_CONTEXT);

/**
 * Exposes the active `ThemeDefinition`, `themeId`, and decoupled `experienceMode`
 * directly from memory (zero `getComputedStyle()` overhead).
 */
export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
