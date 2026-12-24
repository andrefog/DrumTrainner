import { describe, expect, it } from "vitest";
import type { SessionSummary } from "../judge/scoring";
import { ProgressStore } from "../learn/progress";
import { MemoryStorage } from "../learn/storage";
import { isFootPiece } from "../notation/sticking";
import { laneToPiece } from "../song/lanes";
import { parseSong } from "../song/validate";
import {
  EXTRA_STAGE_ADULT_SONG,
  EXTRA_STAGE_BPM,
  EXTRA_STAGE_DRUMLESS_URL,
  EXTRA_STAGE_KIDS_SONG,
  FINAL_BOSS_ADULT_SONG,
  FINAL_BOSS_BPM,
  FINAL_BOSS_DRUMLESS_URL,
  FINAL_BOSS_KIDS_SONG,
  extraStageSongForTheme,
  finalBossSongForTheme,
  isPerfectFinalBossClear,
  shouldBoostFinalBossRockMood,
} from "./finalBoss";

function makeSummary(patch: Partial<SessionSummary>): SessionSummary {
  return {
    score: 100_000,
    accuracy: 100,
    perfect: 1320,
    good: 0,
    miss: 0,
    maxCombo: 1320,
    averageMs: 0,
    tendency: "no tempo",
    ...patch,
  };
}

describe("Final Boss (Sunrise Over the Tarmac) & Extra Stage (Apex Strike) charts integrity", () => {
  it.each([
    ["Final Boss Adult", FINAL_BOSS_ADULT_SONG, FINAL_BOSS_BPM, FINAL_BOSS_DRUMLESS_URL, 105],
    ["Final Boss Kids", FINAL_BOSS_KIDS_SONG, FINAL_BOSS_BPM, FINAL_BOSS_DRUMLESS_URL, 105],
    ["Extra Stage Adult", EXTRA_STAGE_ADULT_SONG, EXTRA_STAGE_BPM, EXTRA_STAGE_DRUMLESS_URL, 1990],
    ["Extra Stage Kids", EXTRA_STAGE_KIDS_SONG, EXTRA_STAGE_BPM, EXTRA_STAGE_DRUMLESS_URL, 1990],
  ])("validates %s chart schema, BPM, calibrated offsetMs, drumless audio, sections, and sticking", (_label, song, expectedBpm, expectedUrl, expectedOffsetMs) => {
    const parsed = parseSong(song);
    expect(parsed.ok).toBe(true);
    expect(song.tempo[0]?.bpm).toBe(expectedBpm);
    expect(song.offsetMs).toBe(expectedOffsetMs);
    expect(song.audio?.backing).toBe(expectedUrl);
    expect((song.sections ?? []).length).toBeGreaterThanOrEqual(6);

    let prevTick = -1;
    for (const note of song.notes) {
      const tick = note.tick ?? 0;
      expect(tick).toBeGreaterThanOrEqual(prevTick);
      prevTick = tick;

      const piece = laneToPiece(note.lane, note.flags);
      if (isFootPiece(piece)) {
        expect(note.hand).toBeUndefined();
      } else {
        expect(note.hand === "R" || note.hand === "L").toBe(true);
      }
    }
  });

  it("picks Kids vs Adult chart variants cleanly by theme", () => {
    expect(finalBossSongForTheme("kids-sky")).toBe(FINAL_BOSS_KIDS_SONG);
    expect(finalBossSongForTheme("kids-pink-pop")).toBe(FINAL_BOSS_KIDS_SONG);
    expect(finalBossSongForTheme("studio-dark")).toBe(FINAL_BOSS_ADULT_SONG);
    expect(finalBossSongForTheme("studio-light")).toBe(FINAL_BOSS_ADULT_SONG);
    expect(FINAL_BOSS_KIDS_SONG.notes.length).toBeLessThan(FINAL_BOSS_ADULT_SONG.notes.length);

    expect(extraStageSongForTheme("kids-sky")).toBe(EXTRA_STAGE_KIDS_SONG);
    expect(extraStageSongForTheme("kids-pink-pop")).toBe(EXTRA_STAGE_KIDS_SONG);
    expect(extraStageSongForTheme("studio-dark")).toBe(EXTRA_STAGE_ADULT_SONG);
    expect(extraStageSongForTheme("studio-light")).toBe(EXTRA_STAGE_ADULT_SONG);
    expect(EXTRA_STAGE_KIDS_SONG.notes.length).toBeLessThan(EXTRA_STAGE_ADULT_SONG.notes.length);
  });
});

describe("Secret Extra Stage visibility & 100% Perfect unlock rule", () => {
  it("stays locked on 99%, on 100% with non-perfect (good) hits, or on incomplete passes", () => {
    const total = FINAL_BOSS_ADULT_SONG.notes.length;

    // 99% accuracy with 1 miss -> NOT unlocked
    expect(isPerfectFinalBossClear(makeSummary({ accuracy: 99, perfect: total - 1, miss: 1 }), total)).toBe(false);

    // 100% rounded accuracy with 1 early/late 'good' hit -> NOT unlocked
    expect(isPerfectFinalBossClear(makeSummary({ accuracy: 100, perfect: total - 1, good: 1, miss: 0 }), total)).toBe(false);

    // Quitting early after 50 perfect hits -> NOT unlocked
    expect(isPerfectFinalBossClear(makeSummary({ accuracy: 100, perfect: 50, good: 0, miss: 0 }), total)).toBe(false);

    // Zero hits -> NOT unlocked
    expect(isPerfectFinalBossClear(makeSummary({ accuracy: 100, perfect: 0, good: 0, miss: 0 }), total)).toBe(false);

    // Exact 100% perfect full clear -> UNLOCKED!
    expect(isPerfectFinalBossClear(makeSummary({ accuracy: 100, perfect: total, good: 0, miss: 0 }), total)).toBe(true);
  });

  it("starts hidden by default and persists Extra Stage unlock independently per profile", () => {
    const storage = new MemoryStorage();
    const store = new ProgressStore({ storage });

    const p1 = store.create("André", { mascotId: "daddy", experienceMode: "adult", theme: "studio-dark" });
    const p2 = store.create("Liz", { mascotId: "liz", experienceMode: "kids", theme: "kids-sky" });
    if (!p1.ok || !p2.ok) throw new Error("create");

    expect(p1.player.extraStageUnlocked).toBe(false);
    expect(p2.player.extraStageUnlocked).toBe(false);

    // Unlock only for p1
    expect(store.unlockExtraStage(p1.player.id)).toBe(true);
    // Second call is idempotent (returns false because already unlocked)
    expect(store.unlockExtraStage(p1.player.id)).toBe(false);

    // Reload from storage: p1 unlocked, p2 still hidden
    const reloaded = new ProgressStore({ storage });
    const loaded1 = reloaded.players().find((p) => p.id === p1.player.id);
    const loaded2 = reloaded.players().find((p) => p.id === p2.player.id);
    expect(loaded1?.extraStageUnlocked).toBe(true);
    expect(loaded2?.extraStageUnlocked).toBe(false);
  });

  it("boosts mascot rock mood during Solo sections or high combo in Final Boss / Extra Stage", () => {
    expect(
      shouldBoostFinalBossRockMood({
        songTitle: "FINAL BOSS — Sunrise Over the Tarmac (Adulto)",
        sectionName: "Solo de Bateria",
        combo: 4,
        playing: true,
      }),
    ).toBe(true);
    expect(
      shouldBoostFinalBossRockMood({
        songTitle: "EXTRA STAGE — Apex Strike (Infantil)",
        sectionName: "Refrão",
        combo: 20,
        playing: true,
      }),
    ).toBe(true);
    expect(
      shouldBoostFinalBossRockMood({
        songTitle: "Sunrise Over the Tarmac",
        sectionName: "Solo de Bateria",
        combo: 20,
        playing: false,
      }),
    ).toBe(false);
  });
});
