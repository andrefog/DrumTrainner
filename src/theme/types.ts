export type ExperienceMode = "kids" | "adult";

export type ThemeId = "kids-sky" | "studio-dark" | "studio-light" | "kids-pink-pop";

export type LegacyThemeId = "infantil" | "escuro" | "claro";

export type ThemeCategory = "kids" | "studio";

export type ThemeColorScheme = "light" | "dark";

export type ThemeButtonStyle = "glossy-3d" | "sleek" | "flat";

export type ThemeBackdropPattern =
  | "clouds-buntings"
  | "sparkles-hearts"
  | "studio-grid"
  | "none";

export type ThemeMascotFrameStyle = "cloud-bubble" | "neon-ring" | "clean-circle";

export const CANONICAL_HIGHWAY_VOICES = [
  "kick",
  "snare",
  "hihat_closed",
  "hihat_open",
  "tom_high",
  "tom_mid",
  "tom_floor",
  "ride",
  "crash",
] as const;

export type HighwayVoiceId = (typeof CANONICAL_HIGHWAY_VOICES)[number];

/** Solid WCAG-AA base tokens kept synchronized with legacy CSS rules (`--bg`, `--text`, etc.). */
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
  green: string;
  sky: string;
  grass: string;
};

/**
 * Strongly typed Design Token contract shared by React/CSS (`--dt-*`) and 60 FPS Canvas renderers.
 * Adding a new theme only requires implementing this interface and registering it in `THEME_REGISTRY`.
 */
export interface ThemeDefinition {
  readonly id: ThemeId;
  readonly label: string;
  readonly shortHint: string;
  readonly category: ThemeCategory;
  readonly colorScheme: ThemeColorScheme;
  readonly previewSwatches: readonly [string, string, string];
  readonly badgeBg: string;
  readonly badgeText: string;
  readonly badgeBorder: string;
  readonly surface: {
    readonly appBg: string;
    readonly panelBg: string;
    readonly cardBg: string;
    readonly cardFrame: string;
    readonly elevatedBg: string;
    readonly border: string;
    readonly borderAccent: string;
    readonly shadowCard: string;
  };
  readonly text: {
    readonly primary: string;
    readonly secondary: string;
    readonly muted: string;
    readonly onPrimary: string;
    readonly titleFill: string;
    readonly titleStroke?: string;
  };
  readonly brand: {
    /** Solid hex primary accent color (safe inside color-mix(), borders, and text). */
    readonly primary: string;
    /** Optional glossy/gradient fill for hero buttons (e.g. celebration modal CTA). */
    readonly primaryGradient: string;
    readonly primaryHover: string;
    readonly secondary: string;
    readonly accent: string;
    readonly streakBg: string;
    readonly streakText: string;
    readonly streakBorder: string;
  };
  /** Explicit high-contrast interactive control tokens (WCAG AA >= 4.5:1 across all themes). */
  readonly controls: {
    readonly primaryBg: string;
    readonly primaryText: string;
    readonly secondaryBg: string;
    readonly secondaryText: string;
    readonly secondaryBorder: string;
    readonly songPillBg: string;
    readonly songPillText: string;
    readonly songPillBorder: string;
    readonly tabActiveBg: string;
    readonly tabActiveText: string;
    readonly tabInactiveBg: string;
    readonly tabInactiveText: string;
  };
  readonly shape: {
    readonly cardRadius: string;
    readonly buttonRadius: string;
    readonly pillRadius: string;
    readonly borderWidth: string;
    readonly buttonStyle: ThemeButtonStyle;
    readonly fontDisplay: string;
    readonly fontBody: string;
  };
  readonly staff: {
    readonly paperBg: string;
    readonly lineColor: string;
    readonly barLineColor: string;
    readonly noteheadColor: string;
    readonly restColor: string;
    readonly playheadColor: string;
    readonly activeBeatBg: string;
    readonly stickingR: string;
    readonly stickingL: string;
  };
  readonly highway: {
    readonly trackBg: string;
    readonly skyTop: string;
    readonly skyMid: string | null;
    readonly skyBottom: string;
    readonly roadVeil: string | null;
    readonly trackGradTop: string;
    readonly trackGradMid: string;
    readonly trackGradBottom: string;
    readonly laneDivider: string;
    readonly outerRail: string;
    readonly outerRailGlow: string;
    readonly hitLine: string;
    readonly hitLineGlow: string;
    readonly padIdleBg: string;
    readonly dimToward: string;
    readonly laneAlpha: number;
    readonly dimLaneAlpha: number;
    readonly rowAlpha: number;
    readonly voices: Readonly<Record<HighwayVoiceId, string>>;
  };
  readonly judgement: {
    readonly perfect: string;
    readonly good: string;
    readonly poor: string;
    readonly miss: string;
    readonly platinum: string;
  };
  readonly decorations: {
    readonly backdropPattern: ThemeBackdropPattern;
    readonly particleColors: readonly string[];
    readonly mascotFrameStyle: ThemeMascotFrameStyle;
  };
  /** Theme-aware scrollbar colors for every overflow region (staff, modals, lists, studio). */
  readonly scrollbar: {
    readonly track: string;
    readonly thumb: string;
    readonly thumbHover: string;
    readonly size: string;
  };
  readonly legacyTokens: ThemeTokens;
}
