import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { getThemeById } from "../../theme/themes";
import { STARTER_CURRICULUM } from "../content";
import { STICKERS } from "../copy";
import type { RewardEvent } from "../rewards";
import { Party, PartyView } from "./Party";
import { buildPartySummary } from "./partyModel";

function makeStickerEvents(count: number): RewardEvent[] {
  const allStickers = Object.values(STICKERS).filter(
    (s) => s.id !== STICKERS.unitHats.id && s.id !== STICKERS.unitFills.id,
  );
  const events: RewardEvent[] = [];
  for (let i = 0; i < count; i++) {
    const sticker = allStickers[i % allStickers.length];
    if (i < allStickers.length) {
      events.push({
        kind: "lesson-complete",
        message: `Lição pronta: Lição ${i + 1}.`,
        mascot: "O mascote bate palminhas.",
        stickerId: sticker.id,
        lessonId: `l-${i + 1}`,
        unitId: null,
      });
    } else {
      events.push({
        kind: "three-stars",
        message: `Três estrelas em Desafio Extra ${i + 1}!`,
        mascot: "O mascote dá um pulo de alegria.",
        stickerId: null,
        lessonId: `extra-${i + 1}`,
        unitId: null,
      });
    }
  }
  return events;
}

function findElementByTestId(node: ReactNode, testId: string): ReactElement<Record<string, unknown>> | null {
  if (!node || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const hit = findElementByTestId(child, testId);
      if (hit) return hit;
    }
    return null;
  }
  if (!isValidElement(node)) return null;
  const props = node.props as Record<string, unknown>;
  if (props["data-testid"] === testId) {
    return node as ReactElement<Record<string, unknown>>;
  }
  if (typeof node.type === "function") {
    const rendered = (node.type as (p: Record<string, unknown>) => ReactNode)(props);
    return findElementByTestId(rendered, testId);
  }
  return findElementByTestId(props.children as ReactNode, testId);
}

describe("Party ('Hora de descansar') view-model & component", () => {
  it("renders friendly empty state with 0 stickers and hides the units section when none unlocked", () => {
    const summary = buildPartySummary({
      events: [],
      streak: 1,
      unitsCatalog: STARTER_CURRICULUM.units,
    });
    expect(summary.stickers).toHaveLength(0);
    expect(summary.units).toHaveLength(0);
    expect(summary.stickerGridLayout).toBe("empty");
    expect(summary.streakLabel).toBe("1 DIA DE SEQUÊNCIA");
    expect(summary.headline).toContain("TREINO RÁPIDO");

    const html = renderToStaticMarkup(
      <Party
        events={[]}
        unitsCatalog={STARTER_CURRICULUM.units}
        theme="kids-sky"
        profileName="Liz"
        mascotChoice="liz"
        streak={1}
        onClose={() => {}}
      />,
    );

    expect(html).toContain('data-testid="party-empty-stickers"');
    expect(html).not.toContain('data-testid="party-stickers-grid"');
    expect(html).not.toContain('data-testid="party-units-section"');
    expect(html).toContain("HORA DE DESCANSAR!");
    expect(html).toContain("1 DIA DE SEQUÊNCIA");
  });

  it("renders compact layout for few stickers (3) and hides units section when no unit unlocked", () => {
    const events = makeStickerEvents(3);
    const summary = buildPartySummary({
      events,
      streak: 4,
      completedLessons: 2,
      unitsCatalog: STARTER_CURRICULUM.units,
    });
    expect(summary.stickers).toHaveLength(3);
    expect(summary.stickerGridLayout).toBe("compact");
    expect(summary.units).toHaveLength(0);
    expect(summary.streakLabel).toBe("4 DIAS DE SEQUÊNCIA");

    const html = renderToStaticMarkup(
      <Party
        events={events}
        unitsCatalog={STARTER_CURRICULUM.units}
        theme="studio-light"
        profileName="Filipe"
        mascotChoice="filipe"
        streak={4}
        completedLessons={2}
        onClose={() => {}}
      />,
    );

    expect(html).toContain('data-theme="studio-light"');
    expect(html).toContain('class="party-stickers-grid is-compact"');
    expect(html).not.toContain('data-testid="party-units-section"');
    expect(html).toContain("4 DIAS DE SEQUÊNCIA");
    expect(html).toContain("party-metrics-row");
  });

  it("handles 12+ stickers cleanly in full 6-column grid alongside unlocked units", () => {
    const stickerEvents = makeStickerEvents(14);
    const unitEvents: RewardEvent[] = [
      {
        kind: "unit-unlocked",
        message: "Unidade nova: O chimbal entra.",
        mascot: "O mascote abre a cortina da próxima unidade.",
        stickerId: STICKERS.unitHats.id,
        lessonId: null,
        unitId: "c3",
      },
      {
        kind: "unit-unlocked",
        message: "Unidade nova: Viradas e crash.",
        mascot: "O mascote abre a cortina da próxima unidade.",
        stickerId: STICKERS.unitFills.id,
        lessonId: null,
        unitId: "c4",
      },
    ];
    const allEvents = [...stickerEvents, ...unitEvents];

    const summary = buildPartySummary({
      events: allEvents,
      streak: 7,
      completedLessons: 9,
      threeStarLessons: 9,
      unitsCatalog: STARTER_CURRICULUM.units,
    });
    expect(summary.stickers.length).toBeGreaterThanOrEqual(12);
    expect(summary.stickerGridLayout).toBe("full");
    expect(summary.units).toHaveLength(2);
    expect(summary.stars).toBe(3);

    const html = renderToStaticMarkup(
      <Party
        events={allEvents}
        unitsCatalog={STARTER_CURRICULUM.units}
        theme="studio-dark"
        profileName="André"
        mascotChoice="daddy"
        streak={7}
        completedLessons={9}
        threeStarLessons={9}
        onClose={() => {}}
      />,
    );

    expect(html).toContain('data-theme="studio-dark"');
    expect(html).toContain('class="party-stickers-grid is-full"');
    expect(html).toContain('data-testid="party-units-section"');
    expect(html).toContain("O CHIMBAL ENTRA");
    expect(html).toContain("VIRADAS E CRASH");
    expect(html).toContain("dt-backdrop-eq");
    const stickerMatches = html.match(/class="party-sticker-card/g) ?? [];
    expect(stickerMatches.length).toBeGreaterThanOrEqual(12);
  });

  it("places mascote-animated exclusively in the left slot (never on the right) and removes old drum Mascot SVG", () => {
    for (const theme of ["kids-sky", "studio-dark", "studio-light", "kids-pink-pop"] as const) {
      const html = renderToStaticMarkup(
        <Party
          events={makeStickerEvents(2)}
          unitsCatalog={STARTER_CURRICULUM.units}
          theme={theme}
          profileName="Liz"
          mascotChoice="liz"
          streak={2}
          onClose={() => {}}
        />,
      );

      // Exactly one mascote-animated element, placed in the left slot with mood="animated"
      const mascotMatches = html.match(/data-component="mascote-animated"/g) ?? [];
      expect(mascotMatches).toHaveLength(1);
      expect(html).toContain('data-component="mascote-animated" data-slot="left" data-mascot="liz" data-mood="animated"');

      // Right slot must NOT contain any mascot or <img>
      const rightSlotMatch = html.match(/data-slot="right"[^>]*>([\s\S]*?)<\/div>/);
      expect(rightSlotMatch).not.toBeNull();
      expect(rightSlotMatch![1]).not.toContain("<img");
      expect(rightSlotMatch![1]).not.toContain("mascote-animated");

      // Old SVG drum Mascot class must not be rendered
      expect(html).not.toContain('class="mascot ');
    }
  });

  it("wires the primary FECHAR button directly to the onClose callback and sticker clicks to onStickerClick", () => {
    const onClose = vi.fn();
    const onStickerClick = vi.fn();
    const events = makeStickerEvents(2);
    const summary = buildPartySummary({
      events,
      streak: 3,
      unitsCatalog: STARTER_CURRICULUM.units,
    });

    const tree = PartyView({
      themeDef: getThemeById("kids-sky"),
      profileName: "Liz",
      activeMascot: "liz",
      summary,
      starGradId: "test-grad",
      bouncingMascot: false,
      bouncingStickerId: null,
      toastText: null,
      onMascotClick: () => {},
      onStickerClick,
      onClose,
    });

    const closeBtn = findElementByTestId(tree, "party-close-btn");
    expect(closeBtn).not.toBeNull();
    (closeBtn!.props.onClick as () => void)();
    expect(onClose).toHaveBeenCalledTimes(1);

    const grid = findElementByTestId(tree, "party-stickers-grid");
    expect(grid).not.toBeNull();
    const firstCard = (grid!.props.children as ReactElement<Record<string, unknown>>[])[0];
    (firstCard.props.onClick as () => void)();
    expect(onStickerClick).toHaveBeenCalledTimes(1);
    expect(onStickerClick).toHaveBeenCalledWith(summary.stickers[0]);
  });
});
