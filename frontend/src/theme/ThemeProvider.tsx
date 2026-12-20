import { useLayoutEffect, useMemo } from "react";
import { applyThemeToRoot } from "./applyTheme";
import { getThemeById } from "./themeRegistry";
import type { ExperienceMode, ThemeId } from "./types";
import { ThemeContext } from "./useTheme";

export function ThemeProvider({
  theme: themeId,
  experienceMode = "kids",
  children,
}: {
  theme: ThemeId;
  experienceMode?: ExperienceMode;
  children: React.ReactNode;
}) {
  const theme = getThemeById(themeId);

  useLayoutEffect(() => {
    applyThemeToRoot(theme, null, experienceMode);
  }, [experienceMode, theme]);

  const value = useMemo(
    () => ({ theme, themeId: theme.id, experienceMode }),
    [experienceMode, theme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
