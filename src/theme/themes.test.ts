import { describe, expect, it } from "vitest";
import { ProgressStore } from "../learn/progress";
import { LEARN_STORAGE_KEY, MemoryStorage } from "../learn/storage";
import { applyThemeToRoot, themeCssVariables } from "./applyTheme";
import {
  CANONICAL_HIGHWAY_VOICES,
  DEFAULT_THEME_ID,
  THEME_IDS,
  THEMES,
  contrastRatio,
  getAllThemes,
  getThemeById,
  getThemesByCategory,
  migrateLegacyProfileTheme,
  themeTextPairs,
} from "./themes";

describe("central theme registry & design tokens", () => {
  it("exposes all 4 registered themes with complete Design Token contracts", () => {
    const all = getAllThemes();
    expect(all.map((t) => t.id)).toEqual(["kids-sky", "kids-pink-pop", "studio-dark", "studio-light"]);
    expect(getThemesByCategory("kids").map((t) => t.id)).toEqual(["kids-sky", "kids-pink-pop"]);
    expect(getThemesByCategory("studio").map((t) => t.id)).toEqual(["studio-dark", "studio-light"]);

    for (const theme of all) {
      expect(theme.label.trim().length).toBeGreaterThan(0);
      expect(theme.previewSwatches).toHaveLength(3);
      expect(theme.surface.appBg).toBeTruthy();
      expect(theme.surface.panelBg).toBeTruthy();
      expect(theme.surface.cardBg).toBeTruthy();
      expect(theme.text.primary).toBeTruthy();
      expect(theme.brand.primary).toBeTruthy();
      expect(theme.shape.cardRadius).toBeTruthy();
      expect(theme.staff.paperBg).toBeTruthy();
      expect(theme.staff.lineColor).toBeTruthy();
      expect(theme.staff.stickingR).toBeTruthy();
      expect(theme.staff.stickingL).toBeTruthy();
      expect(theme.highway.trackBg).toBeTruthy();
      expect(theme.highway.hitLine).toBeTruthy();
      expect(theme.decorations.particleColors.length).toBeGreaterThanOrEqual(3);
      expect(theme.scrollbar.track.trim().length).toBeGreaterThan(0);
      expect(theme.scrollbar.thumb.trim().length).toBeGreaterThan(0);
      expect(theme.scrollbar.thumbHover.trim().length).toBeGreaterThan(0);

      // Every canonical drum voice must be explicitly mapped in highway.voices
      for (const voice of CANONICAL_HIGHWAY_VOICES) {
        expect(theme.highway.voices[voice], `${theme.id} voice ${voice}`).toMatch(/^#[0-9a-fA-F]{6}$/);
      }

      // All 5 judgement tiers must be present
      expect(theme.judgement.perfect).toBeTruthy();
      expect(theme.judgement.good).toBeTruthy();
      expect(theme.judgement.poor).toBeTruthy();
      expect(theme.judgement.miss).toBeTruthy();
      expect(theme.judgement.platinum).toBeTruthy();

      // Solid hex brand.primary (safe in color-mix) + all explicit controls.* tokens (never empty/transparent)
      expect(theme.brand.primary, `${theme.id} brand.primary`).toMatch(/^#[0-9a-fA-F]{6}$/);
      const controlValues = Object.entries(theme.controls);
      expect(controlValues.length).toBe(12);
      for (const [key, val] of controlValues) {
        expect(val, `${theme.id} controls.${key}`).toMatch(/^#[0-9a-fA-F]{6}$/);
        expect(val.toLowerCase()).not.toBe("transparent");
      }

      // Every interactive control fg/bg pair must pass WCAG AA (>= 4.5:1)
      expect(contrastRatio(theme.controls.primaryText, theme.controls.primaryBg), `${theme.id} controls.primary`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.controls.secondaryText, theme.controls.secondaryBg), `${theme.id} controls.secondary`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.controls.songPillText, theme.controls.songPillBg), `${theme.id} controls.songPill`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.controls.tabActiveText, theme.controls.tabActiveBg), `${theme.id} controls.tabActive`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.controls.tabInactiveText, theme.controls.tabInactiveBg), `${theme.id} controls.tabInactive`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps text and controls at WCAG AA contrast in every registered theme", () => {
    for (const id of THEME_IDS) {
      for (const pair of themeTextPairs(THEMES[id])) {
        expect(contrastRatio(pair.fg, pair.bg), `${id} ${pair.name}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("returns a safe default theme without throwing for unknown or removed theme IDs", () => {
    const unknown = getThemeById("inexistente");
    expect(unknown.id).toBe(DEFAULT_THEME_ID);
    expect(getThemeById(null).id).toBe(DEFAULT_THEME_ID);
    expect(getThemeById(undefined).id).toBe(DEFAULT_THEME_ID);

    // Legacy IDs resolve transparently
    expect(getThemeById("infantil").id).toBe("kids-sky");
    expect(getThemeById("escuro").id).toBe("studio-dark");
    expect(getThemeById("claro").id).toBe("studio-light");
  });

  it("injects all --dt-* CSS custom properties and data-* attributes via applyThemeToRoot", () => {
    const pink = getThemeById("kids-pink-pop");
    const dataset: Record<string, string | undefined> = {};
    const props = new Map<string, string>();
    const fakeRoot = {
      dataset,
      style: {
        colorScheme: "",
        setProperty(name: string, value: string) {
          props.set(name, value);
        },
      },
    };

    applyThemeToRoot(pink, fakeRoot, "adult");

    expect(dataset.theme).toBe("kids-pink-pop");
    expect(dataset.themeCategory).toBe("kids");
    expect(dataset.colorScheme).toBe("light");
    expect(dataset.buttonStyle).toBe("glossy-3d");
    expect(dataset.backdrop).toBe("sparkles-hearts");
    expect(dataset.experienceMode).toBe("adult");
    expect(fakeRoot.style.colorScheme).toBe("light");
    expect(props.get("color-scheme")).toBe("light");

    const expectedVars = themeCssVariables(pink);
    expect(props.get("--dt-bg-app")).toBe(pink.surface.appBg);
    expect(props.get("--dt-card-bg")).toBe(pink.surface.cardBg);
    expect(props.get("--dt-brand-primary")).toBe(pink.brand.primary);
    expect(props.get("--dt-ctrl-primary-bg")).toBe(pink.controls.primaryBg);
    expect(props.get("--dt-ctrl-song-bg")).toBe(pink.controls.songPillBg);
    expect(props.get("--dt-ctrl-secondary-text")).toBe(pink.controls.secondaryText);
    expect(props.get("--dt-staff-line")).toBe(pink.staff.lineColor);
    expect(props.get("--dt-highway-hitline")).toBe(pink.highway.hitLine);
    expect(props.get("--dt-judge-platinum")).toBe(pink.judgement.platinum);
    expect(props.get("--dt-scrollbar-track")).toBe(pink.scrollbar.track);
    expect(props.get("--dt-scrollbar-thumb")).toBe(pink.scrollbar.thumb);
    expect(props.get("--dt-scrollbar-thumb-hover")).toBe(pink.scrollbar.thumbHover);
    expect(props.get("--dt-scrollbar-size")).toBe(pink.scrollbar.size);
    expect(props.size).toBe(Object.keys(expectedVars).length + 1);
  });

  it("defines non-empty scrollbar tokens on every registered theme and injects color-scheme", () => {
    for (const theme of getAllThemes()) {
      expect(theme.scrollbar.track.trim().length, `${theme.id} scrollbar.track`).toBeGreaterThan(0);
      expect(theme.scrollbar.thumb.trim().length, `${theme.id} scrollbar.thumb`).toBeGreaterThan(0);
      expect(theme.scrollbar.thumbHover.trim().length, `${theme.id} scrollbar.thumbHover`).toBeGreaterThan(0);
      expect(theme.scrollbar.size).toBe("8px");

      const dataset: Record<string, string | undefined> = {};
      const props = new Map<string, string>();
      const fakeRoot = {
        dataset,
        style: {
          colorScheme: "",
          setProperty(name: string, value: string) {
            props.set(name, value);
          },
        },
      };
      applyThemeToRoot(theme, fakeRoot);
      expect(fakeRoot.style.colorScheme).toBe(theme.colorScheme);
      expect(props.get("color-scheme")).toBe(theme.colorScheme);
      expect(props.get("--dt-scrollbar-track")).toBe(theme.scrollbar.track);
      expect(props.get("--dt-scrollbar-thumb")).toBe(theme.scrollbar.thumb);
      expect(props.get("--dt-scrollbar-thumb-hover")).toBe(theme.scrollbar.thumbHover);
      expect(props.get("--dt-scrollbar-size")).toBe("8px");
    }
  });

  it("migrates legacy localStorage profiles to decoupled { experienceMode, themeId } without losing progress", () => {
    expect(migrateLegacyProfileTheme({ kind: "kid", legacyTheme: "infantil" })).toEqual({
      experienceMode: "kids",
      themeId: "kids-sky",
    });
    expect(migrateLegacyProfileTheme({ kind: "adult", legacyTheme: "escuro" })).toEqual({
      experienceMode: "adult",
      themeId: "studio-dark",
    });
    expect(migrateLegacyProfileTheme({ kind: "adult", legacyTheme: "claro" })).toEqual({
      experienceMode: "adult",
      themeId: "studio-light",
    });
    expect(migrateLegacyProfileTheme({ kind: "kid", themeId: "tema-removido" })).toEqual({
      experienceMode: "kids",
      themeId: "kids-sky",
    });

    const storage = new MemoryStorage();
    storage.set(
      LEARN_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        activePlayerId: "liz",
        players: [
          {
            id: "liz",
            name: "Liz",
            avatar: "🐱",
            mascotId: "liz",
            kind: "kid",
            createdAt: "2026-01-01T00:00:00.000Z",
            prefs: { theme: "infantil" },
            lessons: {
              "c1-pulso": { stars: 3, bestAccuracy: 100, platinum: true, attempts: 4, passes: 4, targetPasses: 2, bestBpm: 90, lastBpm: 90 },
            },
            songs: {},
            practiceDays: ["2026-01-01", "2026-01-02"],
            stickers: ["first-star", "streak-3"],
          },
          {
            id: "andre",
            name: "André",
            avatar: "🥁",
            mascotId: "daddy",
            kind: "adult",
            createdAt: "2026-01-01T00:00:00.000Z",
            prefs: { theme: "escuro" },
            lessons: {
              "c1-pulso": { stars: 2, bestAccuracy: 82, attempts: 1, passes: 1, targetPasses: 1, bestBpm: 100, lastBpm: 100 },
            },
            songs: {},
            practiceDays: ["2026-01-02"],
            stickers: ["first-star"],
          },
          {
            id: "tomas",
            name: "Tomás",
            avatar: "🥁",
            mascotId: "tomas",
            kind: "adult",
            createdAt: "2026-01-01T00:00:00.000Z",
            prefs: { theme: "claro" },
            lessons: {},
            songs: {},
            practiceDays: [],
            stickers: [],
          },
        ],
      }),
    );

    const store = new ProgressStore({ storage });
    const [liz, andre, tomas] = store.players();

    expect(liz.experienceMode).toBe("kids");
    expect(liz.themeId).toBe("kids-sky");
    expect(liz.prefs.theme).toBe("kids-sky");
    expect(liz.lessons["c1-pulso"]?.stars).toBe(3);
    expect(liz.lessons["c1-pulso"]?.platinum).toBe(true);
    expect(liz.stickers).toEqual(["first-star", "streak-3"]);

    expect(andre.experienceMode).toBe("adult");
    expect(andre.themeId).toBe("studio-dark");
    expect(andre.lessons["c1-pulso"]?.stars).toBe(2);

    expect(tomas.experienceMode).toBe("adult");
    expect(tomas.themeId).toBe("studio-light");

    // Switching Liz to Rosinha Pop changes ONLY her visual theme while keeping kids pedagogy
    const updated = store.patchAppearance("liz", { themeId: "kids-pink-pop" });
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;
    expect(updated.player.experienceMode).toBe("kids");
    expect(updated.player.kind).toBe("kid");
    expect(updated.player.themeId).toBe("kids-pink-pop");
    expect(updated.player.prefs.theme).toBe("kids-pink-pop");
    expect(updated.player.stickers).toEqual(["first-star", "streak-3"]);
  });
});
