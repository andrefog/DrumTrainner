import type { ExperienceMode, ThemeDefinition } from "./types";

/**
 * Maps a `ThemeDefinition` to every `--dt-*` Design Token CSS variable plus legacy base tokens
 * (`--bg`, `--text`, `--accent`, etc.) so all existing and new stylesheets stay 100% synchronized.
 */
export function themeCssVariables(theme: ThemeDefinition): Record<string, string> {
  const legacy = theme.legacyTokens;
  return {
    // Design System Tokens (--dt-*)
    "--dt-bg-app": theme.surface.appBg,
    "--dt-panel-bg": theme.surface.panelBg,
    "--dt-card-bg": theme.surface.cardBg,
    "--dt-card-frame": theme.surface.cardFrame,
    "--dt-elevated-bg": theme.surface.elevatedBg,
    "--dt-border": theme.surface.border,
    "--dt-border-accent": theme.surface.borderAccent,
    "--dt-shadow-card": theme.surface.shadowCard,

    "--dt-text-primary": theme.text.primary,
    "--dt-text-secondary": theme.text.secondary,
    "--dt-text-muted": theme.text.muted,
    "--dt-text-on-primary": theme.text.onPrimary,
    "--dt-title-fill": theme.text.titleFill,
    "--dt-title-stroke": theme.text.titleStroke ?? "transparent",

    "--dt-brand-primary": theme.brand.primary,
    "--dt-brand-primary-gradient": theme.brand.primaryGradient,
    "--dt-brand-primary-hover": theme.brand.primaryHover,
    "--dt-brand-secondary": theme.brand.secondary,
    "--dt-brand-accent": theme.brand.accent,
    "--dt-streak-bg": theme.brand.streakBg,
    "--dt-streak-text": theme.brand.streakText,
    "--dt-streak-border": theme.brand.streakBorder,

    // Explicit high-contrast interactive controls (--dt-ctrl-*)
    "--dt-ctrl-primary-bg": theme.controls.primaryBg,
    "--dt-ctrl-primary-text": theme.controls.primaryText,
    "--dt-ctrl-secondary-bg": theme.controls.secondaryBg,
    "--dt-ctrl-secondary-text": theme.controls.secondaryText,
    "--dt-ctrl-secondary-border": theme.controls.secondaryBorder,
    "--dt-controls-secondary-bg": theme.controls.secondaryBg,
    "--dt-controls-secondary-text": theme.controls.secondaryText,
    "--dt-controls-secondary-border": theme.controls.secondaryBorder,
    "--dt-ctrl-song-bg": theme.controls.songPillBg,
    "--dt-ctrl-song-text": theme.controls.songPillText,
    "--dt-ctrl-song-border": theme.controls.songPillBorder,
    "--dt-ctrl-tab-active-bg": theme.controls.tabActiveBg,
    "--dt-ctrl-tab-active-text": theme.controls.tabActiveText,
    "--dt-ctrl-tab-inactive-bg": theme.controls.tabInactiveBg,
    "--dt-ctrl-tab-inactive-text": theme.controls.tabInactiveText,
    "--dt-controls-tab-active-bg": theme.controls.tabActiveBg,
    "--dt-controls-tab-active-text": theme.controls.tabActiveText,
    "--dt-controls-tab-inactive-bg": theme.controls.tabInactiveBg,
    "--dt-controls-tab-inactive-text": theme.controls.tabInactiveText,

    "--dt-radius-card": theme.shape.cardRadius,
    "--dt-radius-button": theme.shape.buttonRadius,
    "--dt-radius-pill": theme.shape.pillRadius,
    "--dt-border-width": theme.shape.borderWidth,
    "--dt-font-display": theme.shape.fontDisplay,
    "--dt-font-body": theme.shape.fontBody,

    "--dt-staff-paper": theme.staff.paperBg,
    "--dt-staff-line": theme.staff.lineColor,
    "--dt-staff-barline": theme.staff.barLineColor,
    "--dt-staff-notehead": theme.staff.noteheadColor,
    "--dt-staff-rest": theme.staff.restColor,
    "--dt-staff-playhead": theme.staff.playheadColor,
    "--dt-staff-active-beat": theme.staff.activeBeatBg,
    "--dt-sticking-r": theme.staff.stickingR,
    "--dt-sticking-l": theme.staff.stickingL,

    "--dt-highway-bg": theme.highway.trackBg,
    "--dt-hw-track-top": theme.highway.trackGradTop,
    "--dt-hw-track-mid": theme.highway.trackGradMid,
    "--dt-hw-track-bottom": theme.highway.trackGradBottom,
    "--dt-highway-divider": theme.highway.laneDivider,
    "--dt-highway-hitline": theme.highway.hitLine,
    "--dt-highway-hitline-glow": theme.highway.hitLineGlow,
    "--dt-pad-idle-bg": theme.highway.padIdleBg,

    "--dt-judge-perfect": theme.judgement.perfect,
    "--dt-judge-good": theme.judgement.good,
    "--dt-judge-poor": theme.judgement.poor,
    "--dt-judge-miss": theme.judgement.miss,
    "--dt-judge-platinum": theme.judgement.platinum,

    "--dt-badge-bg": theme.badgeBg,
    "--dt-badge-text": theme.badgeText,
    "--dt-badge-border": theme.badgeBorder,
    "--dt-swatch-0": theme.previewSwatches[0],
    "--dt-swatch-1": theme.previewSwatches[1],
    "--dt-swatch-2": theme.previewSwatches[2],

    "--dt-scrollbar-track": theme.scrollbar.track,
    "--dt-scrollbar-thumb": theme.scrollbar.thumb,
    "--dt-scrollbar-thumb-hover": theme.scrollbar.thumbHover,
    "--dt-scrollbar-size": theme.scrollbar.size,

    // Synchronized legacy CSS tokens
    "--bg": legacy.bg,
    "--text": legacy.text,
    "--muted": legacy.muted,
    "--control": legacy.control,
    "--control-text": legacy.controlText,
    "--line": legacy.line,
    "--accent": legacy.accent,
    "--sheet": legacy.sheet,
    "--sheet-ink": legacy.sheetInk,
    "--play": legacy.play,
    "--play-text": legacy.playText,
    "--playhead": legacy.playhead,
    "--stage": legacy.stage,
    "--glow-a": legacy.glowA,
    "--glow-b": legacy.glowB,
    "--glow-c": legacy.glowC,
    "--green": legacy.green,
    "--sky": legacy.sky,
    "--grass": legacy.grass,
  };
}

export type ThemeRootTarget = {
  dataset: Record<string, string | undefined>;
  style: {
    setProperty(name: string, value: string): void;
    colorScheme?: string;
  };
};

/**
 * Applies a `ThemeDefinition` to `:root` (or any test target element):
 * sets `data-theme`, `data-theme-category`, `data-color-scheme`, `data-button-style`, `data-backdrop`,
 * and injects every `--dt-*` and base CSS Custom Property.
 */
export function applyThemeToRoot(
  theme: ThemeDefinition,
  target?: ThemeRootTarget | null,
  experienceMode?: ExperienceMode,
): void {
  const root: ThemeRootTarget | null =
    target ?? (typeof document !== "undefined" ? document.documentElement : null);
  if (!root) return;

  root.dataset.theme = theme.id;
  root.dataset.themeCategory = theme.category;
  root.dataset.colorScheme = theme.colorScheme;
  root.dataset.buttonStyle = theme.shape.buttonStyle;
  root.dataset.backdrop = theme.decorations.backdropPattern;
  if (experienceMode) {
    root.dataset.experienceMode = experienceMode;
  }

  root.style.colorScheme = theme.colorScheme;
  root.style.setProperty("color-scheme", theme.colorScheme);

  const vars = themeCssVariables(theme);
  for (const [key, value] of Object.entries(vars)) {
    root.style.setProperty(key, value);
  }
}
