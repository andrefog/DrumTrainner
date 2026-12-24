import { describe, expect, it } from "vitest";
import type { SessionSummary } from "../judge/scoring";
import { STICKERS } from "./copy";
import { STARTER_CURRICULUM } from "./content";
import { createLearnKit } from "./kit";
import { isoDay, practiceStreak, ProgressStore, seedStarterPlayers } from "./progress";
import { LEARN_STORAGE_KEY, learnLocalStorage, MemoryStorage } from "./storage";

describe("practice streak", () => {
  it("counts consecutive local days and keeps yesterday alive", () => {
    expect(practiceStreak(["2024-02-28", "2024-02-29", "2024-03-01"], "2024-03-01")).toMatchObject({ streak: 3, practicedToday: true });
    expect(practiceStreak(["2026-02-27", "2026-02-28", "2026-03-01"], "2026-03-01").streak).toBe(3);
    expect(practiceStreak(["2026-03-01"], "2026-03-02")).toMatchObject({ streak: 1, practicedToday: false });
    expect(practiceStreak(["2026-03-01"], "2026-03-03").streak).toBe(0);
    expect(practiceStreak(["2026-03-01", "2026-03-03"], "2026-03-03").streak).toBe(1);
    expect(isoDay(new Date(2026, 2, 1))).toBe("2026-03-01");
  });
});

describe("progress store", () => {
  it("creates, renames, and deletes profiles", () => {
    const store = newStore();
    expect(store.create("   ").ok).toBe(false);
    expect(store.create("a".repeat(25)).ok).toBe(false);
    const liz = store.create("  Liz  ");
    const andre = store.create("André");
    if (!liz.ok || !andre.ok) throw new Error("create");
    expect(liz.player.name).toBe("Liz");
    expect(store.active()?.name).toBe("André");
    expect(store.rename(liz.player.id, "  Liz  Souza ").ok).toBe(true);
    expect(store.players().map((player) => player.name)).toEqual(["Liz Souza", "André"]);
    expect(store.rename("nope", "Ninguém").ok).toBe(false);
    expect(store.delete(andre.player.id)).toBe(true);
    expect(store.active()?.name).toBe("Liz Souza");
    expect(store.delete("nope")).toBe(false);
    expect(store.select("missing")).toBe(false);
  });

  it("persists stars, unlocks, stickers, and the streak per player", () => {
    const storage = new MemoryStorage();
    let now = new Date(2026, 2, 1, 10, 0, 0);
    const store = new ProgressStore({ storage, now: () => now, id: ids() });
    const seeded = seedStarterPlayers(store);
    expect(seeded.map((player) => player.name)).toEqual(["Liz", "André"]);
    expect(store.unlocked("c1-pulso")).toBe(true);
    expect(store.unlocked("c1-colcheias")).toBe(false);
    expect(store.lessonCards().filter((card) => card.unlocked)).toHaveLength(1);

    const weak = store.record("c1-pulso", summary(2, 0, 8), 60);
    if (!weak.ok) throw new Error(weak.error);
    expect(weak.review.stars).toBe(0);
    expect(weak.review.platinum).toBe(false);
    expect(store.unlocked("c1-colcheias")).toBe(false);

    const passed = store.record("c1-pulso", summary(9, 0, 1), 60);
    if (!passed.ok) throw new Error(passed.error);
    expect(passed.progress.stars).toBe(3);
    expect(passed.progress.platinum).toBe(false);
    expect(passed.events.map((event) => event.kind)).toEqual(["lesson-complete", "three-stars"]);
    expect(store.stickers()).toEqual([STICKERS.caixa.id, STICKERS.threeStars.id]);
    expect(store.unlocked("c1-colcheias")).toBe(true);

    const plat = store.record("c1-pulso", summary(10, 0, 0), 60);
    if (!plat.ok) throw new Error(plat.error);
    expect(plat.progress.stars).toBe(3);
    expect(plat.progress.platinum).toBe(true);
    expect(plat.progress.bestAccuracy).toBe(100);

    const worse = store.record("c1-pulso", summary(2, 0, 8), 60);
    if (!worse.ok) throw new Error(worse.error);
    expect(worse.progress.stars).toBe(3);
    expect(worse.progress.platinum).toBe(true);
    expect(worse.progress.bestAccuracy).toBe(100);
    expect(worse.progress.attempts).toBe(4);
    expect(worse.events).toEqual([]);

    store.select(store.players().find((player) => player.name === "André")!.id);
    expect(store.starsOf("c1-pulso")).toBe(0);
    expect(store.stickers()).toEqual([]);
    store.select(store.players()[0].id);

    now = new Date(2026, 2, 2, 10, 0, 0);
    store.record("c1-colcheias", summary(7, 0, 3), 60);
    store.record("c1-pausas", summary(7, 0, 3), 60);
    now = new Date(2026, 2, 3, 10, 0, 0);
    const third = store.record("c1-acentos", summary(8, 0, 2), 60);
    if (!third.ok) throw new Error(third.error);
    expect(store.streak()).toMatchObject({ streak: 3, practicedToday: true, totalDays: 3 });
    expect(third.events.some((event) => event.kind === "streak")).toBe(true);
    expect(store.unlocked("m0-rlrl")).toBe(true);
    expect(store.unlocked("c2-dupla")).toBe(false);
    expect(third.events.some((event) => event.kind === "unit-unlocked")).toBe(false);

    const reloaded = new ProgressStore({ storage, now: () => now });
    expect(reloaded.active()?.name).toBe("Liz");
    expect(reloaded.starsOf("c1-pulso")).toBe(3);
    expect(reloaded.active()?.lessons["c1-pulso"]?.platinum).toBe(true);
    expect(reloaded.unlocked("m0-rlrl")).toBe(true);
    expect(reloaded.stickers()).toContain(STICKERS.streak3.id);
    expect(JSON.parse(storage.get(LEARN_STORAGE_KEY) ?? "{}").version).toBe(1);
  });

  it("masters a lesson only after enough passes at the target tempo", () => {
    const store = newStore();
    store.create("Liz");
    store.record("c2-dupla", summary(10, 0, 0), 64);
    expect(store.mastered("c2-dupla")).toBe(false);
    store.record("c2-dupla", summary(10, 0, 0), 84);
    expect(store.mastered("c2-dupla")).toBe(false);
    store.record("c2-dupla", summary(10, 0, 0), 90);
    expect(store.mastered("c2-dupla")).toBe(true);
    expect(store.active()?.lessons["c2-dupla"]?.bestBpm).toBe(84);
  });

  it("ignores corrupt storage and refuses a take with nobody selected", () => {
    const storage = new MemoryStorage();
    storage.set(LEARN_STORAGE_KEY, "{");
    const broken = new ProgressStore({ storage });
    expect(broken.players()).toEqual([]);
    expect(broken.record("c1-pulso", summary(1, 0, 0), 60).ok).toBe(false);
    storage.set(LEARN_STORAGE_KEY, JSON.stringify({ version: 2, players: [] }));
    expect(new ProgressStore({ storage }).players()).toEqual([]);
    expect(learnLocalStorage.get("drumtrainner.learn.missing")).toBeNull();
    expect(() => learnLocalStorage.set("drumtrainner.learn.missing", "1")).not.toThrow();
  });

  it("builds a kit the screen can call without a DOM", () => {
    const kit = createLearnKit({ storage: new MemoryStorage(), id: ids(), sessionMinutes: 4 });
    expect(kit.catalog).toBe(STARTER_CURRICULUM);
    expect(kit.session.limitSec).toBe(300);
    expect(kit.song(kit.catalog.lessons[0]).notes.length).toBeGreaterThan(0);
    const review = kit.rate(summary(10, 0, 0), kit.catalog.lessons[0].goal);
    expect(review.stars).toBe(3);
  });
});

function newStore(): ProgressStore {
  return new ProgressStore({ storage: new MemoryStorage(), id: ids() });
}

function ids(): () => string {
  let n = 0;
  return () => `p${++n}`;
}

function summary(perfect: number, good: number, miss: number): SessionSummary {
  const total = perfect + good + miss;
  return {
    score: 0,
    accuracy: total ? Math.round((100 * (perfect + good * 0.5)) / total) : 0,
    perfect,
    good,
    miss,
    maxCombo: 0,
    averageMs: 0,
    tendency: "no tempo",
  };
}
