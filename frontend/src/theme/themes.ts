export type ThemeId = "claro" | "escuro" | "infantil";

export type ThemeTokens = {
  bg: string;
  text: string;
  muted: string;
  control: string;
  controlText: string;
  line: string;
  accent: string;
  sheet: string;
  sheetInk: string;
  play: string;
  playText: string;
  playhead: string;
  stage: string;
  glowA: string;
  glowB: string;
  glowC: string;
  /** Text-safe green. Decorations may use a brighter grass. */
  green: string;
  sky: string;
  grass: string;
};

export const THEME_IDS: readonly ThemeId[] = ["claro", "escuro", "infantil"];

export const THEMES: Record<ThemeId, ThemeTokens> = {
  claro: {
    bg: "#ffffff",
    text: "#1c1917",
    muted: "#44403c",
    control: "#ffffff",
    controlText: "#1c1917",
    line: "#d6d3d1",
    accent: "#5b21b6",
    sheet: "#ffffff",
    sheetInk: "#1c1917",
    play: "#5b21b6",
    playText: "#ffffff",
    playhead: "#be123c",
    stage: "#4a5768",
    glowA: "#ffffff",
    glowB: "#ffffff",
    glowC: "#ffffff",
    green: "#166534",
    sky: "#ffffff",
    grass: "#ffffff",
  },
  escuro: {
    bg: "#14121c",
    text: "#f7f4ec",
    muted: "#e4dcc8",
    control: "#2a2640",
    controlText: "#f7f4ec",
    line: "#6d6890",
    accent: "#e9d5ff",
    sheet: "#1b1730",
    sheetInk: "#f7f4ec",
    play: "#6d28d9",
    playText: "#ffffff",
    playhead: "#fb7185",
    stage: "#121826",
    glowA: "#14121c",
    glowB: "#14121c",
    glowC: "#14121c",
    green: "#bbf7d0",
    sky: "#14121c",
    grass: "#14121c",
  },
  infantil: {
    bg: "#e7f6ff",
    text: "#10243f",
    muted: "#1d3f73",
    control: "#ffffff",
    controlText: "#10243f",
    line: "#f6c445",
    accent: "#0b4f9c",
    sheet: "#ffffff",
    sheetInk: "#10243f",
    play: "#c62828",
    playText: "#ffffff",
    playhead: "#c62828",
    stage: "#5b46e0",
    glowA: "#ffe14a",
    glowB: "#4da3ff",
    glowC: "#ff5a5a",
    green: "#146c36",
    sky: "#7ec8ff",
    grass: "#2f9e44",
  },
};

export const THEME_LABEL: Record<ThemeId, string> = {
  claro: "Claro",
  escuro: "Escuro",
  infantil: "Infantil",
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
