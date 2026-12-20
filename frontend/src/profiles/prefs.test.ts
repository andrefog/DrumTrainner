import { describe, expect, it } from "vitest";
import { ProgressStore } from "../learn/progress";
import { MemoryStorage } from "../learn/storage";
import { defaultPrefs, parsePrefs } from "./prefs";

describe("profile preferences", () => {
  it("does not invent a player, and a kid profile starts colorful", () => {
    const store = new ProgressStore({ storage: new MemoryStorage(), id: () => "p1" });
    expect(store.players()).toEqual([]);
    const created = store.create("Lia", { avatar: "🐱", kind: "kid" });
    if (!created.ok) throw new Error("create");
    expect(created.player.kind).toBe("kid");
    expect(created.player.avatar).toBe("🐱");
    expect(created.player.prefs).toEqual(defaultPrefs("kid"));
    expect(created.player.prefs.theme).toBe("kids-sky");
    expect(created.player.prefs.pro).toBe(false);
    expect(created.player.prefs.countCharacter).toBe("ghostSpider");
    expect(created.player.prefs.region).toBe("auto");
    expect(created.player.prefs.festivity).toBe("auto");
    expect(created.player.prefs.visualEffects).toBe(true);
    expect(parsePrefs({ visualEffects: false }, "kid").visualEffects).toBe(false);
    expect(parsePrefs({ visualEffects: "invalid" }, "kid").visualEffects).toBe(true);
  });

  it("gives an adult the printed-sheet theme and keeps lessons when prefs change", () => {
    const storage = new MemoryStorage();
    const store = new ProgressStore({ storage, id: () => "p1" });
    const created = store.create("Ana", { kind: "adult" });
    if (!created.ok) throw new Error("create");
    expect(created.player.prefs.theme).toBe("studio-light");
    expect(created.player.prefs.pro).toBe(true);
    store.record("c1-pulso", { score: 1, accuracy: 100, perfect: 4, good: 0, miss: 0, maxCombo: 4, averageMs: 0, tendency: "no tempo" }, 80);
    expect(store.patchPrefs(created.player.id, { theme: "studio-dark", metronome: false, volume: 0.4, lastPresetId: "groove_verso" })).toBe(true);
    const again = new ProgressStore({ storage });
    expect(again.active()?.prefs.theme).toBe("studio-dark");
    expect(again.active()?.prefs.volume).toBe(0.4);
    expect(again.active()?.prefs.lastPresetId).toBe("groove_verso");
    expect(again.starsOf("c1-pulso")).toBeGreaterThan(0);
    expect(parsePrefs({ theme: "nope", volume: 4 }, "kid").theme).toBe("kids-sky");
    expect(parsePrefs({ theme: "escuro" }, "kid").theme).toBe("studio-dark");
    expect(parsePrefs({ theme: "kids-pink-pop" }, "kid").theme).toBe("kids-pink-pop");
    expect(parsePrefs({ theme: "infantil" }, "adult").theme).toBe("kids-sky");
    expect(parsePrefs({ theme: "escuro" }, "adult").theme).toBe("studio-dark");
    expect(parsePrefs({ theme: "claro" }, "adult").theme).toBe("studio-light");
    expect(parsePrefs({ theme: "nope", volume: 4 }, "kid").volume).toBe(1);
  });
});
