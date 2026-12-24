import { describe, expect, it } from "vitest";
import { STICKERS } from "../copy";
import { STARTER_CURRICULUM } from "../content";
import { unitCards } from "../curriculum";
import { loadCurriculum } from "../curriculum";
import type { Lesson, Unit } from "../types";
import { buildTrail } from "./trail";

describe("achievement trail", () => {
  it("opens the snare pulse and locks every later medal", () => {
    const trail = buildTrail(unitCards(STARTER_CURRICULUM, {}), { name: "Liz", streak: 0, ownedStickers: [] });
    expect(trail.name).toBe("Liz");
    expect(trail.nodes).toHaveLength(98);
    expect(trail.nodes.slice(0, 4).map((node) => node.title)).toEqual([
      "Sequência de caixa",
      "Colcheias na caixa",
      "Caixa e pausa",
      "Acentos na caixa",
    ]);
    expect(trail.nodes[0]).toMatchObject({ lessonId: "c1-pulso", badge: "pulse", unlocked: true, earned: false, stars: 0 });
    expect(trail.nextLessonId).toBe("c1-pulso");
    expect(trail.nodes.filter((node) => node.unlocked)).toHaveLength(1);
    expect(trail.nodes.every((node) => !node.earned)).toBe(true);
    expect(trail.units.map((unit) => unit.unlocked)).toEqual([true, false, false, false, false, false, false, false, false]);
    expect(trail.stickers.every((sticker) => !sticker.owned)).toBe(true);
    expect(trail.stickers).toHaveLength(Object.keys(STICKERS).length);
  });

  it("earns the medal at the star threshold and reveals the next step", () => {
    const oneStar = buildTrail(unitCards(STARTER_CURRICULUM, { "c1-pulso": 1 }), {
      name: "Liz",
      streak: 1,
      ownedStickers: [],
    });
    expect(oneStar.nodes[0]).toMatchObject({ stars: 1, earned: false, unlocked: true });
    expect(oneStar.nodes[1].unlocked).toBe(false);
    expect(oneStar.nextLessonId).toBe("c1-pulso");

    const passed = buildTrail(unitCards(STARTER_CURRICULUM, { "c1-pulso": 2 }), {
      name: "Liz",
      streak: 1,
      ownedStickers: [STICKERS.caixa.id],
    });
    expect(passed.nodes[0]).toMatchObject({ earned: true, stars: 2, badge: "pulse" });
    expect(passed.nodes[1]).toMatchObject({ lessonId: "c1-colcheias", unlocked: true, earned: false });
    expect(passed.nodes[2].unlocked).toBe(false);
    expect(passed.nextLessonId).toBe("c1-colcheias");
    expect(passed.stickers.find((sticker) => sticker.id === STICKERS.caixa.id)?.owned).toBe(true);
    expect(passed.stickers.filter((sticker) => sticker.owned)).toHaveLength(1);
  });

  it("keeps the kick unit closed until the snare achievements are passed", () => {
    const snare = {
      "c1-pulso": 2,
      "c1-colcheias": 3,
      "c1-pausas": 2,
    };
    const early = buildTrail(unitCards(STARTER_CURRICULUM, snare), { name: "Liz", streak: 2, ownedStickers: [] });
    expect(early.units[1].unlocked).toBe(false);
    expect(early.nodes.find((node) => node.lessonId === "c2-dupla")?.unlocked).toBe(false);

    const ready = buildTrail(unitCards(STARTER_CURRICULUM, { ...snare, "c1-acentos": 2 }), {
      name: "Liz",
      streak: 3,
      ownedStickers: [],
    });
    expect(ready.nodes.find((node) => node.lessonId === "m0-rlrl")).toMatchObject({ unlocked: true });
    expect(ready.nodes.find((node) => node.lessonId === "c2-dupla")?.unlocked).toBe(false);
    expect(ready.units[1].unlocked).toBe(false);
  });

  it("shows an achievement that exists only as curriculum data", () => {
    const lesson: Lesson = {
      id: "nova",
      unitId: "n",
      title: "Ritmo novo",
      description: "Mais um passo.",
      badge: "nova-medalha",
      stickerId: null,
      pieces: ["snare"],
      bpmMin: 60,
      bpmTarget: 60,
      bars: 1,
      chart: { kind: "pattern", layers: [{ cells: [{ quarter: 0, lane: "snare" }] }] },
      goal: { minStars: 2, minAccuracy: 60, passesAtTarget: 1 },
      callAndResponse: true,
      requires: [],
    };
    const unit: Unit = {
      id: "n",
      title: "Extra",
      description: "Uma conquista a mais.",
      order: 1,
      lessonIds: ["nova"],
      unlockStickerId: null,
    };
    const catalog = loadCurriculum([unit], [lesson]);
    const trail = buildTrail(unitCards(catalog, { nova: 2 }), { name: "Liz", streak: 0, ownedStickers: [] });
    expect(trail.nodes).toEqual([
      expect.objectContaining({ lessonId: "nova", title: "Ritmo novo", badge: "nova-medalha", earned: true, unlocked: true }),
    ]);
    expect(trail.nextLessonId).toBeNull();
  });
});
