import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AppMenu } from "../ui/AppMenu";
import { HandsIcon } from "../ui/transportIcons";
import { ThemeBackdrop } from "./ThemeBackdrop";
import { getAllThemes, getThemeById } from "./themes";

describe("strict decoupling of experienceMode (layout/icons) vs themeId (colors) and ThemeBackdrop variants", () => {
  it("renders the adult menu (including Dispositivo, Estúdio and all dynamic themes) when experienceMode='adult' uses themeId='kids-pink-pop'", () => {
    const html = renderToStaticMarkup(
      <AppMenu
        busy={false}
        experienceMode="adult"
        theme="kids-pink-pop"
        error=""
        onClose={() => {}}
        onFile={() => {}}
        onPackage={() => {}}
        onDrills={() => {}}
        onMapping={() => {}}
        onSettings={() => {}}
        onHelp={() => {}}
        onTheme={() => {}}
        onProfiles={() => {}}
        onLearn={() => {}}
        onStudio={() => {}}
        learnLabel="Aprender"
        localCharts={[]}
        onOpenLocal={() => {}}
        onRenameLocal={() => {}}
        onRemoveLocal={() => {}}
        historySongs={[]}
        favoriteSongs={[]}
        shelfBusyId={null}
        isSongFavorite={() => false}
        onOpenSavedSong={() => {}}
        onToggleSavedFavorite={() => {}}
      />,
    );

    // Must render adult card layout, NEVER the kids toy layout
    expect(html).toContain('data-menu-layout="adult"');
    expect(html).toContain("menu-grid-adult");
    expect(html).not.toContain("menu-card-infantil");
    const adultCards = html.match(/class="menu-card-dark"/g) ?? [];
    expect(adultCards).toHaveLength(7);
    expect(html).toContain("Estúdio");
    expect(html).toContain("Dispositivo");
    expect(html).toContain("Configurações");
    expect(html).toContain("Trocar perfil");

    // Compact footer ThemePickerButton starts closed displaying the active theme label
    expect(html).toContain('data-component="theme-picker"');
    expect(html).toContain('data-open="0"');
    expect(html).toContain(getThemeById("kids-pink-pop").label);
    expect(getAllThemes().length).toBeGreaterThanOrEqual(4);
  });

  it("renders the clean adult HandsIcon when experienceMode='adult' even with kids-pink-pop or kids-sky, and kids HandsIcon only when experienceMode='kids'", () => {
    const adultPink = renderToStaticMarkup(<HandsIcon experienceMode="adult" theme="kids-pink-pop" size={22} />);
    const adultSky = renderToStaticMarkup(<HandsIcon experienceMode="adult" theme="kids-sky" size={22} />);
    const kidsDark = renderToStaticMarkup(<HandsIcon experienceMode="kids" theme="studio-dark" size={28} />);

    expect(adultPink).toContain('class="hands-icon-adult"');
    expect(adultPink).not.toContain("hands-icon-kids");
    expect(adultSky).toContain('class="hands-icon-adult"');
    expect(adultSky).not.toContain("hands-icon-kids");

    expect(kidsDark).toContain('class="hands-icon-kids"');
    expect(kidsDark).not.toContain("hands-icon-adult");
  });

  it("suppresses buntings and clouds in ThemeBackdrop variant='gameplay' and renders them exclusively in variant='celebration'", () => {
    for (const id of ["kids-sky", "kids-pink-pop"] as const) {
      const theme = getThemeById(id);

      const gameplayHtml = renderToStaticMarkup(<ThemeBackdrop theme={theme} variant="gameplay" />);
      expect(gameplayHtml).toBe("");
      expect(gameplayHtml).not.toContain("dt-flags-left");
      expect(gameplayHtml).not.toContain('data-buntings="1"');
      expect(gameplayHtml).not.toContain("dt-cloud");

      const celebrationHtml = renderToStaticMarkup(<ThemeBackdrop theme={theme} variant="celebration" />);
      expect(celebrationHtml).toContain('data-backdrop-variant="celebration"');
      expect(celebrationHtml).toContain('data-buntings="1"');
      expect(celebrationHtml).toContain("dt-flags-left");
      expect(celebrationHtml).toContain("dt-flags-right");
    }

    // Studio dark gameplay keeps only the subtle grid without buntings or equalizer
    const darkGameplay = renderToStaticMarkup(
      <ThemeBackdrop theme={getThemeById("studio-dark")} variant="gameplay" showEqualizer />,
    );
    expect(darkGameplay).toContain('data-backdrop-variant="gameplay"');
    expect(darkGameplay).toContain("dt-backdrop-grid");
    expect(darkGameplay).not.toContain("dt-flags-left");
    expect(darkGameplay).not.toContain("dt-backdrop-eq");
  });
});
