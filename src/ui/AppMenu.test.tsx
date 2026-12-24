import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ExperienceMode, ThemeId } from "../theme/themes";
import { AppMenu } from "./AppMenu";
import { MENU_ARCHIVE_ICON, MENU_CARD_ICONS, type MenuCardIconId } from "./menuCardIcons";

const EXPECTED_ICON_IDS: readonly MenuCardIconId[] = [
  "learn",
  "drills",
  "studio",
  "device",
  "settings",
  "help",
  "switch-profile",
];

function renderMenu(experienceMode: ExperienceMode, theme: ThemeId): string {
  return renderToStaticMarkup(
    <AppMenu
      busy={false}
      experienceMode={experienceMode}
      theme={theme}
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
}

function extractMenuIconTags(html: string): string[] {
  return html.match(/<img\b[^>]*data-menu-icon="[^"]+"[^>]*>/g) ?? [];
}

describe("AppMenu 3D card and archive icons", () => {
  it("exposes all 6 card assets in MENU_CARD_ICONS and archive icon in MENU_ARCHIVE_ICON", () => {
    expect(Object.keys(MENU_CARD_ICONS).sort()).toEqual([...EXPECTED_ICON_IDS].sort());
    for (const id of EXPECTED_ICON_IDS) {
      expect(typeof MENU_CARD_ICONS[id]).toBe("string");
      expect(MENU_CARD_ICONS[id].length).toBeGreaterThan(0);
    }
    expect(typeof MENU_ARCHIVE_ICON).toBe("string");
    expect(MENU_ARCHIVE_ICON.length).toBeGreaterThan(0);
  });

  it("renders the kids menu cards + top Arquivo button with 3D <img> icons (reusing settings for Ajustes and omitting Dispositivo)", () => {
    const html = renderMenu("kids", "kids-sky");
    const iconTags = extractMenuIconTags(html);

    // 6 cards + 1 archive button icon
    expect(iconTags).toHaveLength(7);

    const archiveTag = iconTags.find((item) => item.includes('data-menu-icon="archive"'));
    expect(archiveTag).toBeDefined();
    expect(archiveTag).toContain(`src="${MENU_ARCHIVE_ICON}"`);
    expect(archiveTag).toContain('class="menu-archive-icon"');
    expect(archiveTag).toContain('alt=""');
    expect(archiveTag).toContain('aria-hidden="true"');
    expect(archiveTag).toContain('draggable="false"');

    const expectedKidsCards: ReadonlyArray<{ id: MenuCardIconId; label: string; variant: string }> = [
      { id: "learn", label: "Aprender", variant: "is-kids-hero" },
      { id: "drills", label: "Treinos", variant: "is-kids-hero" },
      { id: "studio", label: "Estúdio", variant: "is-kids-compact" },
      { id: "help", label: "Ajuda", variant: "is-kids-compact" },
      { id: "switch-profile", label: "Trocar perfil", variant: "is-kids-compact" },
      { id: "settings", label: "Ajustes", variant: "is-kids-compact" },
    ];

    for (const { id, label, variant } of expectedKidsCards) {
      expect(html).toContain(label);
      const tag = iconTags.find((item) => item.includes(`data-menu-icon="${id}"`));
      expect(tag).toBeDefined();
      expect(tag).toContain(`src="${MENU_CARD_ICONS[id]}"`);
      expect(tag).toContain('alt=""');
      expect(tag).toContain('aria-hidden="true"');
      expect(tag).toContain('draggable="false"');
      expect(tag).toContain(`class="menu-card-icon ${variant}"`);
    }

    expect(html).toContain("Minhas Músicas");
    expect(html).not.toContain("Dispositivo");
    expect(html).not.toContain('data-menu-icon="device"');
    // Utility icons (Histórico, Favoritos, Busca) stay SVG
    expect(html).toContain("<svg");
  });

  it("renders all adult menu cards + top Arquivo button with 3D <img> icons even with themeId='kids-pink-pop'", () => {
    const html = renderMenu("adult", "kids-pink-pop");
    const iconTags = extractMenuIconTags(html);

    // 7 cards + 1 archive button icon
    expect(iconTags).toHaveLength(8);

    const archiveTag = iconTags.find((item) => item.includes('data-menu-icon="archive"'));
    expect(archiveTag).toBeDefined();
    expect(archiveTag).toContain(`src="${MENU_ARCHIVE_ICON}"`);
    expect(archiveTag).toContain('class="menu-archive-icon"');

    const expectedAdultCards: ReadonlyArray<{ id: MenuCardIconId; label: string }> = [
      { id: "learn", label: "Aprender" },
      { id: "drills", label: "Treinos" },
      { id: "studio", label: "Estúdio" },
      { id: "device", label: "Dispositivo" },
      { id: "settings", label: "Configurações" },
      { id: "help", label: "Ajuda" },
      { id: "switch-profile", label: "Trocar perfil" },
    ];

    for (const { id, label } of expectedAdultCards) {
      expect(html).toContain(label);
      const tag = iconTags.find((item) => item.includes(`data-menu-icon="${id}"`));
      expect(tag).toBeDefined();
      expect(tag).toContain(`src="${MENU_CARD_ICONS[id]}"`);
      expect(tag).toContain('alt=""');
      expect(tag).toContain('aria-hidden="true"');
      expect(tag).toContain('draggable="false"');
      expect(tag).toContain('class="menu-card-icon is-adult"');
    }
  });
});
