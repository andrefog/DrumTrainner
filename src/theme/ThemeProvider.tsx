import { useCallback, useLayoutEffect, useMemo, useState } from "react";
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
  const [previewState, setPreviewState] = useState<{
    committed: ThemeId;
    preview: ThemeId | null;
  }>({ committed: themeId, preview: null });

  // Automatically clear any stale preview whenever the committed theme prop changes.
  const previewThemeId =
    previewState.committed === themeId ? previewState.preview : null;

  const setPreviewTheme = useCallback(
    (next: ThemeId | null) => {
      setPreviewState({ committed: themeId, preview: next });
    },
    [themeId],
  );

  const effectiveTheme = getThemeById(previewThemeId ?? themeId);

  useLayoutEffect(() => {
    applyThemeToRoot(effectiveTheme, null, experienceMode);
  }, [experienceMode, effectiveTheme]);

  const value = useMemo(
    () => ({
      theme: effectiveTheme,
      themeId: effectiveTheme.id,
      committedThemeId: themeId,
      previewThemeId,
      experienceMode,
      setPreviewTheme,
    }),
    [effectiveTheme, themeId, previewThemeId, experienceMode, setPreviewTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
