import { useLayoutEffect } from "react";
import { THEMES, type ThemeId } from "./themes";

const CSS: Record<keyof (typeof THEMES)["claro"], string> = {
  bg: "--bg",
  text: "--text",
  muted: "--muted",
  control: "--control",
  controlText: "--control-text",
  line: "--line",
  accent: "--accent",
  sheet: "--sheet",
  sheetInk: "--sheet-ink",
  play: "--play",
  playText: "--play-text",
  playhead: "--playhead",
  stage: "--stage",
  glowA: "--glow-a",
  glowB: "--glow-b",
  glowC: "--glow-c",
  green: "--green",
  sky: "--sky",
  grass: "--grass",
};

export function ThemeProvider({ theme, children }: { theme: ThemeId; children: React.ReactNode }) {
  useLayoutEffect(() => {
    const root = document.documentElement;
    const tokens = THEMES[theme];
    root.dataset.theme = theme;
    for (const [key, variable] of Object.entries(CSS) as [keyof typeof CSS, string][]) {
      root.style.setProperty(variable, tokens[key]);
    }
  }, [theme]);
  return children;
}
