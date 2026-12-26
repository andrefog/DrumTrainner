import { describe, expect, it } from "vitest";
import {
  bestRunKey,
  bestRunStatusCopy,
  evaluateBestRun,
  formatSignedDelta,
  isFullSongRunEligible,
  summaryToBestRun,
} from "./bestRun";
import type { SessionSummary } from "./scoring";
import { ProgressStore } from "../learn/progress";
import { MemoryStorage } from "../learn/storage";

function makeSummary(overrides: Partial<SessionSummary> = {}): SessionSummary {
  return {
    score: 1200,
    accuracy: 84,
    perfect: 20,
    good: 8,
    poor: 3,
    miss: 2,
    maxCombo: 14,
    averageMs: -6,
    tendency: "no tempo",
    ...overrides,
  };
}

describe("BestRun persistence and comparison (ProgressStore)", () => {
  it("saves 1st run as initial record with previousBest === null and compares subsequent runs against previousBest", () => {
    let clock = 1_700_000_000_000;
    const storage = new MemoryStorage();
    const store = new ProgressStore({ storage, now: () => new Date(clock) });
    const created = store.create("André", { experienceMode: "adult" });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const playerId = created.player.id;
    const key = bestRunKey({
      songId: "song-1",
      experienceMode: "adult",
      judgeDifficulty: "normal",
    });

    // 1st run -> no previousBest, saved as initial record
    const first = store.recordBestRun(playerId, key, makeSummary({ score: 1200, accuracy: 82 }));
    expect(first.status).toBe("first");
    expect(first.previousBest).toBeNull();
    expect(first.didSave).toBe(true);
    expect(first.deltas).toBeNull();
    expect(store.getBestRun(playerId, key)?.score).toBe(1200);

    // 2nd run -> worse score -> keeps previous record, compares against 1200
    clock += 60_000;
    const worse = store.recordBestRun(playerId, key, makeSummary({ score: 1080, accuracy: 79, maxCombo: 10 }));
    expect(worse.status).toBe("kept-best");
    expect(worse.didSave).toBe(false);
    expect(worse.previousBest?.score).toBe(1200);
    expect(worse.deltas?.score).toBe(-120);
    expect(worse.deltas?.accuracy).toBe(-3);
    expect(store.getBestRun(playerId, key)?.score).toBe(1200);

    // 3rd run -> exact tie -> neutral tie status, keeps stored record
    clock += 60_000;
    const tied = store.recordBestRun(playerId, key, makeSummary({ score: 1200, accuracy: 82, maxCombo: 14 }));
    expect(tied.status).toBe("tied");
    expect(tied.didSave).toBe(false);
    expect(tied.deltas?.score).toBe(0);

    // 4th run -> improved record -> saves 1650 AND returns previousBest (1200) for comparison!
    clock += 60_000;
    const record = store.recordBestRun(
      playerId,
      key,
      makeSummary({ score: 1650, accuracy: 88, perfect: 26, good: 5, poor: 1, miss: 1, maxCombo: 22 }),
    );
    expect(record.status).toBe("new-record");
    expect(record.didSave).toBe(true);
    expect(record.previousBest?.score).toBe(1200);
    expect(record.savedBest?.score).toBe(1650);
    expect(record.deltas?.score).toBe(450);
    expect(record.deltas?.accuracy).toBe(6);
    expect(record.deltas?.counts.perfect).toBe(6);
    expect(store.getBestRun(playerId, key)?.score).toBe(1650);

    // Reloading ProgressStore from same storage preserves bestRuns cleanly
    const reloaded = new ProgressStore({ storage });
    expect(reloaded.getBestRun(playerId, key)?.score).toBe(1650);
  });

  it("scopes records separately by profile, song, experienceMode, and judgeDifficulty", () => {
    const store = new ProgressStore({ storage: new MemoryStorage() });
    const p1 = store.create("Liz", { experienceMode: "kids" });
    const p2 = store.create("André", { experienceMode: "adult" });
    if (!p1.ok || !p2.ok) throw new Error("failed to create profiles");

    const kKids = bestRunKey({ songId: "song-a", experienceMode: "kids", judgeDifficulty: "easy" });
    const kAdult = bestRunKey({ songId: "song-a", experienceMode: "adult", judgeDifficulty: "normal" });

    store.recordBestRun(p1.player.id, kKids, makeSummary({ score: 900 }));
    store.recordBestRun(p2.player.id, kAdult, makeSummary({ score: 2400 }));

    expect(store.getBestRun(p1.player.id, kKids)?.score).toBe(900);
    expect(store.getBestRun(p1.player.id, kAdult)).toBeNull();
    expect(store.getBestRun(p2.player.id, kAdult)?.score).toBe(2400);
    expect(store.getBestRun(p2.player.id, kKids)).toBeNull();
  });

  it("prevents partial runs / active selections / loops from overwriting the full-song record", () => {
    expect(
      isFullSongRunEligible({
        summary: makeSummary({ perfect: 10, good: 0, poor: 0, miss: 0 }),
        hasManualSelection: true,
        hasLoopMarks: false,
        eligibleNoteCount: 10,
      }),
    ).toBe(false);

    expect(
      isFullSongRunEligible({
        summary: makeSummary({ perfect: 5, good: 0, poor: 0, miss: 0 }),
        hasManualSelection: false,
        hasLoopMarks: false,
        eligibleNoteCount: 50,
      }),
    ).toBe(false);

    expect(
      isFullSongRunEligible({
        summary: makeSummary({ perfect: 40, good: 5, poor: 2, miss: 3 }),
        hasManualSelection: false,
        hasLoopMarks: false,
        eligibleNoteCount: 50,
      }),
    ).toBe(true);

    const prev = summaryToBestRun(makeSummary({ score: 1200 }));
    const partialHigher = summaryToBestRun(makeSummary({ score: 9999 }));
    const res = evaluateBestRun(partialHigher, prev, false);
    expect(res.status).toBe("partial");
    expect(res.didSave).toBe(false);
    expect(res.savedBest?.score).toBe(1200);
  });

  it("formats signed deltas and PT-BR status copy per experience mode", () => {
    expect(formatSignedDelta(450, " pts")).toBe("+450 pts");
    expect(formatSignedDelta(-3, "%")).toBe("-3%");
    expect(formatSignedDelta(0, "%")).toBe("0%");
    expect(bestRunStatusCopy("new-record", "adult").label).toBe("Novo recorde!");
    expect(bestRunStatusCopy("new-record", "kids").label).toBe("Você passou sua marca!");
    expect(bestRunStatusCopy("tied", "adult").label).toBe("Empatou com seu recorde!");
  });
});
