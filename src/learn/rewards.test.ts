import { describe, expect, it } from "vitest";
import { STICKERS } from "./copy";
import { STARTER_CURRICULUM } from "./content";
import { lessonById, unitById } from "./curriculum";
import { planRewards, RewardBus } from "./rewards";

describe("rewards", () => {
  it("celebrates a first pass, three stars, and a newly opened unit", () => {
    const lesson = lessonById(STARTER_CURRICULUM, "c2-dupla");
    const first = unitById(STARTER_CURRICULUM, "m0");
    const second = unitById(STARTER_CURRICULUM, "m1");
    if (!lesson || !first || !second) throw new Error("missing");
    const planned = planRewards({
      lesson,
      previousStars: 0,
      nextStars: 3,
      unlockedUnitsBefore: [first],
      unlockedUnitsAfter: [first, second],
      previousStreak: 2,
      streak: 3,
      ownedStickers: [],
    });
    expect(planned.events.map((event) => event.kind)).toEqual(["lesson-complete", "three-stars", "unit-unlocked", "streak"]);
    expect(planned.stickers).toEqual([
      STICKERS.juntos.id,
      STICKERS.threeStars.id,
      STICKERS.unitHats.id,
      STICKERS.streak3.id,
    ]);
    expect(planned.events.every((event) => event.mascot.includes("mascote"))).toBe(true);
    expect(planned.events.every((event) => !event.message.includes("%"))).toBe(true);
  });

  it("does not grant the same sticker twice", () => {
    const lesson = lessonById(STARTER_CURRICULUM, "c1-pulso");
    const unit = unitById(STARTER_CURRICULUM, "m0");
    if (!lesson || !unit) throw new Error("missing");
    const again = planRewards({
      lesson,
      previousStars: 2,
      nextStars: 3,
      unlockedUnitsBefore: [unit],
      unlockedUnitsAfter: [unit],
      previousStreak: 3,
      streak: 3,
      ownedStickers: [STICKERS.caixa.id, STICKERS.threeStars.id],
    });
    expect(again.events.map((event) => event.kind)).toEqual(["three-stars"]);
    expect(again.events[0]?.stickerId).toBeNull();
    expect(again.stickers).toEqual([STICKERS.caixa.id, STICKERS.threeStars.id]);
  });

  it("delivers events to subscribers and lets them leave", () => {
    const bus = new RewardBus();
    const heard: string[] = [];
    const leave = bus.subscribe((event) => heard.push(event.kind));
    bus.emit({ kind: "streak", message: "Oi", mascot: "O mascote acena.", stickerId: null, lessonId: null, unitId: null });
    leave();
    bus.emit({ kind: "streak", message: "De novo", mascot: "O mascote acena.", stickerId: null, lessonId: null, unitId: null });
    expect(heard).toEqual(["streak"]);
  });
});
