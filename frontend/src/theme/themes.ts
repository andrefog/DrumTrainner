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
    stage: "#f5f5f4",
    glowA: "#ffffff",
    glowB: "#ffffff",
    glowC: "#ffffff",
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
    stage: "#0c0a12",
    glowA: "#14121c",
    glowB: "#14121c",
    glowC: "#14121c",
  },
  infantil: {
    bg: "#fff6ec",
    text: "#2a1848",
    muted: "#5b3d6e",
    control: "#ffffff",
    controlText: "#2a1848",
    line: "#e7cbb8",
    accent: "#6d28d9",
    sheet: "#fffdf8",
    sheetInk: "#241533",
    play: "#6d28d9",
    playText: "#ffffff",
    playhead: "#e11d48",
    stage: "#140c22",
    glowA: "#ffe08a",
    glowB: "#c4b5fd",
    glowC: "#fda4af",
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
