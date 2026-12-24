import { describe, expect, it } from "vitest";
import type { LessonProgress } from "../../learn/progress";
import { presetSongId } from "../../songs/shelf";
import { EXERCISES } from "../../train/library";
import {
  availableMeters,
  buildDrillCatalog,
  buildQuickWarmup,
  countDrillsByCategory,
  drillToWaitPassage,
  filterDrills,
  groupDrillsBySubFamily,
  pickDailyChallenge,
  resolveDrillProgress,
} from "./drillsModel";

function makeProgress(overrides: Partial<LessonProgress> = {}): LessonProgress {
  return {
    attempts: 1,
    passes: 1,
    targetPasses: 0,
    stars: 2,
    bestAccuracy: 82,
    bestBpm: 95,
    lastBpm: 90,
    ...overrides,
  };
}

describe("drillsModel", () => {
  it("builds the expanded Treinos catalog with category counts and dynamic meters", () => {
    const catalog = buildDrillCatalog(EXERCISES);
    expect(catalog.length).toBe(EXERCISES.length);
    expect(catalog.length).toBeGreaterThan(42);

    const counts = countDrillsByCategory(catalog);
    expect(counts.grooves + counts.fills + counts.rudiments + counts.feet + counts.songs).toBe(catalog.length);
    expect(counts.grooves).toBeGreaterThan(0);
    expect(counts.fills).toBeGreaterThan(0);
    expect(counts.rudiments).toBeGreaterThan(0);
    expect(counts.feet).toBeGreaterThan(0);
    expect(counts.songs).toBe(23);

    const meters = availableMeters(catalog);
    expect(meters).toContain("4/4");
    expect(meters).toContain("3/4");
    expect(meters).toContain("6/8");
  });

  it("resolves drill progress cleanly across new, in_progress, and mastered states", () => {
    const sampleId = EXERCISES[0].id;
    expect(resolveDrillProgress(sampleId)).toEqual({
      stars: 0,
      platinum: false,
      bestAccuracy: null,
      bestBpm: null,
      attempts: 0,
      status: "new",
    });

    const inProg = resolveDrillProgress(sampleId, {
      [presetSongId(sampleId)]: {
        full: makeProgress({ stars: 2, bestAccuracy: 84, bestBpm: 92 }),
      },
    });
    expect(inProg.status).toBe("in_progress");
    expect(inProg.stars).toBe(2);
    expect(inProg.bestAccuracy).toBe(84);
    expect(inProg.bestBpm).toBe(92);

    const mastered = resolveDrillProgress(
      sampleId,
      undefined,
      {
        [sampleId]: makeProgress({ stars: 3, bestAccuracy: 96, bestBpm: 110 }),
      },
    );
    expect(mastered.status).toBe("mastered");
    expect(mastered.stars).toBe(3);
    expect(mastered.bestAccuracy).toBe(96);
    expect(mastered.bestBpm).toBe(110);
  });

  it("applies combined category, accent-insensitive search, meter, difficulty, and status filters", () => {
    const masteredGroove = EXERCISES.find((e) => e.category === "grooves" && e.level === "Fácil")!;
    const catalog = buildDrillCatalog(EXERCISES, {
      songsProgress: {
        [presetSongId(masteredGroove.id)]: {
          full: makeProgress({ stars: 3, bestAccuracy: 95, bestBpm: 100 }),
        },
      },
    });

    const masteredOnly = filterDrills(catalog, {
      category: "grooves",
      difficulty: "Fácil",
      meter: masteredGroove.meterLabel,
      status: "mastered",
      query: "",
    });
    expect(masteredOnly.map((d) => d.id)).toEqual([masteredGroove.id]);

    const pendingOnly = filterDrills(catalog, {
      category: "grooves",
      difficulty: "Fácil",
      meter: masteredGroove.meterLabel,
      status: "pending",
      query: "",
    });
    expect(pendingOnly.some((d) => d.id === masteredGroove.id)).toBe(false);

    // Accent-insensitive search across badge/subFamily/title
    const bossaResults = filterDrills(catalog, {
      category: "grooves",
      difficulty: "all",
      meter: "all",
      status: "all",
      query: "bossa",
    });
    expect(bossaResults.length).toBeGreaterThan(0);
    expect(bossaResults.every((d) => d.category === "grooves")).toBe(true);

    const waltz34 = filterDrills(catalog, {
      category: "grooves",
      difficulty: "all",
      meter: "3/4",
      status: "all",
      query: "",
    });
    expect(waltz34.length).toBeGreaterThan(0);
    expect(waltz34.every((d) => d.meterLabel === "3/4")).toBe(true);
  });

  it("groups filtered drills by sub-family preserving all items", () => {
    const catalog = buildDrillCatalog(EXERCISES);
    const grooves = filterDrills(catalog, {
      category: "grooves",
      difficulty: "all",
      meter: "all",
      status: "all",
      query: "",
    });
    const groups = groupDrillsBySubFamily(grooves);
    expect(groups.length).toBeGreaterThanOrEqual(2);
    const totalGrouped = groups.reduce((acc, g) => acc + g.items.length, 0);
    expect(totalGrouped).toBe(grooves.length);
  });

  it("picks a deterministic daily challenge preferring unmastered approachable drills", () => {
    const catalog = buildDrillCatalog(EXERCISES);
    const pickA = pickDailyChallenge(catalog, "2026-04-10");
    const pickB = pickDailyChallenge(catalog, "2026-04-10");
    expect(pickA).not.toBeNull();
    expect(pickA?.id).toBe(pickB?.id);
    expect(pickA?.difficulty).not.toBe("Difícil");

    // Fallback when all drills are mastered
    const allMastered = catalog.map((d) => ({ ...d, status: "mastered" as const, stars: 3 as const }));
    const fallbackPick = pickDailyChallenge(allMastered, "2026-04-10");
    expect(fallbackPick).not.toBeNull();

    expect(pickDailyChallenge([], "2026-04-10")).toBeNull();
  });

  it("builds a balanced 3-step quick warmup: 1 rudiment + 1 feet + 1 groove", () => {
    const catalog = buildDrillCatalog(EXERCISES);
    const warmup = buildQuickWarmup(catalog);
    expect(warmup).toHaveLength(3);
    expect(warmup.map((d) => d.category)).toEqual(["rudiments", "feet", "grooves"]);
    expect(new Set(warmup.map((d) => d.id)).size).toBe(3);

    // Graceful fill if catalog only has grooves
    const onlyGrooves = catalog.filter((d) => d.category === "grooves").slice(0, 4);
    expect(buildQuickWarmup(onlyGrooves)).toHaveLength(3);
    expect(buildQuickWarmup([])).toEqual([]);
  });

  it("converts exercises into valid WaitPassage payloads for the real WaitModeScreen", () => {
    const singleBarGroove = EXERCISES.find((e) => e.category === "grooves" && e.score.sections[0]?.barCount === 1)!;
    const expanded = drillToWaitPassage(singleBarGroove, 108);
    expect(expanded.title).toBe(singleBarGroove.title);
    expect(expanded.bpm).toBe(108);
    expect(expanded.barCount).toBe(2);
    expect(expanded.notes.length).toBe(singleBarGroove.score.notes.length * 2);
    expect(expanded.notes.some((n) => n.bar === 0)).toBe(true);
    expect(expanded.notes.some((n) => n.bar === 1)).toBe(true);

    const multiBarFill = EXERCISES.find((e) => e.category === "fills" && e.score.sections[0]?.barCount > 1)!;
    const fillPassage = drillToWaitPassage(multiBarFill);
    expect(fillPassage.barCount).toBe(multiBarFill.score.sections[0].barCount);
    expect(fillPassage.bpm).toBe(multiBarFill.score.bpm);
  });
});
