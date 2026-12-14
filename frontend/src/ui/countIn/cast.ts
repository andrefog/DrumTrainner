import type { ThemeId } from "../../theme/themes";

/** Which original character plays the count-off. Add a theme by adding a key. */
export type CountCharacterId = "hedgehog" | "metalhead";

export const COUNT_CHARACTER_BY_THEME: Record<ThemeId, CountCharacterId> = {
  infantil: "hedgehog",
  claro: "metalhead",
  escuro: "metalhead",
};
