import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Scoreboard, type SessionSummary } from "../judge/scoring";
import { STARTER_CURRICULUM } from "../learn/content";
import { ProgressStore } from "../learn/progress";
import { LEARN_STORAGE_KEY, MemoryStorage } from "../learn/storage";
import { buildRoadmapModel } from "../learn/ui/roadmap/roadmapModel";
import { WaitResultCard } from "../ui/wait/WaitMiniGameOverlays";
import {
  appendRunHistory,
  classifyTimingStability,
  computeTimingStats,
  CONSISTENCY_RULES,
  evaluateLessonConsistency,
  formatConsistencyEvolution,
  resolveTargetLaps,
  sanitizeRecentRuns,
  type LessonRunRecord,
} from "./consistency";
import type { WaitChallengeProgress } from "./waitMode";

function makeSummary(
  perfect: number,
  good: number,
  miss: number,
  jitterMs = 15,
  averageMs = 0,
): SessionSummary {
  const total = perfect + good + miss;
  return {
    score: perfect * 100 + good * 50,
    accuracy: total > 0 ? Math.round((100 * (perfect + good)) / total) : 0,
    perfect,
    good,
    poor: 0,
    miss,
    maxCombo: perfect + good,
    averageMs,
    tendency: averageMs < -12 ? "adiantado" : averageMs > 12 ? "atrasado" : "no tempo",
    jitterMs,
  };
}

function makeRun(overrides: Partial<LessonRunRecord> = {}): LessonRunRecord {
  return {
    timestamp: 1_700_000_000_000,
    accuracyPercent: 95,
    jitterMs: 18,
    bpm: 80,
    stars: 3,
    mode: "adult",
    ...overrides,
  };
}

describe("consistency engine — timing stability (jitterMs & offset)", () => {
  it("returns zero jitterMs for identical hit deltas and scales proportionally for oscillating hits", () => {
    expect(computeTimingStats([])).toEqual({
      sampleCount: 0,
      avgOffsetMs: 0,
      jitterMs: 0,
      tendency: "no tempo",
    });

    const identical = computeTimingStats([12, 12, 12, 12, 12]);
    expect(identical.jitterMs).toBe(0);
    expect(identical.avgOffsetMs).toBe(12);

    const smallOsc = computeTimingStats([-10, 10, -10, 10]);
    const doubleOsc = computeTimingStats([-20, 20, -20, 20]);
    const quadOsc = computeTimingStats([-40, 40, -40, 40]);

    expect(smallOsc.jitterMs).toBe(10);
    expect(doubleOsc.jitterMs).toBe(20);
    expect(quadOsc.jitterMs).toBe(40);
    expect(doubleOsc.jitterMs).toBe(smallOsc.jitterMs * 2);
    expect(quadOsc.jitterMs).toBe(smallOsc.jitterMs * 4);

    const rushing = computeTimingStats([-30, -25, -35, -30]);
    expect(rushing.avgOffsetMs).toBe(-30);
    expect(rushing.tendency).toBe("adiantado");

    const dragging = computeTimingStats([28, 32, 30, 30]);
    expect(dragging.avgOffsetMs).toBe(30);
    expect(dragging.tendency).toBe("atrasado");
  });

  it("classifies stability labels distinctly for adult vs kids experienceMode", () => {
    expect(classifyTimingStability(15, "adult")).toEqual({ tier: "tight", label: "Relógio Suíço" });
    expect(classifyTimingStability(22, "adult")).toEqual({ tier: "tight", label: "Relógio Suíço" });
    expect(classifyTimingStability(30, "adult")).toEqual({ tier: "steady", label: "Pulso Firme" });
    expect(classifyTimingStability(38, "adult")).toEqual({ tier: "steady", label: "Pulso Firme" });
    expect(classifyTimingStability(45, "adult")).toEqual({ tier: "uneven", label: "Oscilando" });

    expect(classifyTimingStability(15, "kids")).toEqual({ tier: "tight", label: "No Ritmo!" });
    expect(classifyTimingStability(30, "kids")).toEqual({ tier: "steady", label: "Mandou Bem!" });
    expect(classifyTimingStability(50, "kids")).toEqual({ tier: "uneven", label: "Quase lá!" });
  });

  it("captures all hit deltas inside Scoreboard.summary()", () => {
    const board = new Scoreboard();
    board.register("perfect", -10);
    board.register("perfect", 10);
    board.register("good", -10);
    board.register("poor", 10);
    board.markMiss();
    const sum = board.summary();
    expect(sum.jitterMs).toBe(10);
    expect(sum.hitDeltasMs).toEqual([-10, 10, -10, 10]);
  });
});

describe("consistency engine — session endurance laps (targetLaps)", () => {
  it("assigns 4–8 laps for kids and 12–16 laps for adult across the entire curriculum", () => {
    for (const lesson of STARTER_CURRICULUM.lessons) {
      const kidsLaps = resolveTargetLaps(lesson, "kids");
      const adultLaps = resolveTargetLaps(lesson, "adult");
      expect(kidsLaps).toBeGreaterThanOrEqual(4);
      expect(kidsLaps).toBeLessThanOrEqual(8);
      expect(adultLaps).toBeGreaterThanOrEqual(12);
      expect(adultLaps).toBeLessThanOrEqual(16);
      expect(adultLaps).toBeGreaterThan(kidsLaps);
    }
  });
});

describe("consistency engine — rolling queue limits", () => {
  it("keeps at most 10 runs in adult mode (11th drops the oldest) and 5 in kids mode (6th drops the oldest)", () => {
    let adultQueue: LessonRunRecord[] = [];
    for (let i = 1; i <= 11; i++) {
      adultQueue = appendRunHistory(
        adultQueue,
        makeRun({ timestamp: i * 1000, accuracyPercent: 80 + i, mode: "adult" }),
        "adult",
      );
    }
    expect(adultQueue).toHaveLength(CONSISTENCY_RULES.adult.maxRecentRuns);
    expect(adultQueue).toHaveLength(10);
    expect(adultQueue[0]?.timestamp).toBe(2000);
    expect(adultQueue[9]?.timestamp).toBe(11000);

    let kidsQueue: LessonRunRecord[] = [];
    for (let i = 1; i <= 6; i++) {
      kidsQueue = appendRunHistory(
        kidsQueue,
        makeRun({ timestamp: i * 1000, accuracyPercent: 80 + i, mode: "kids" }),
        "kids",
      );
    }
    expect(kidsQueue).toHaveLength(CONSISTENCY_RULES.kids.maxRecentRuns);
    expect(kidsQueue).toHaveLength(5);
    expect(kidsQueue[0]?.timestamp).toBe(2000);
    expect(kidsQueue[4]?.timestamp).toBe(6000);
  });
});

describe("consistency engine — Mastery ('Afiado'), regressions ('Enferrujou'), and unlocks", () => {
  it("does NOT grant Mastery from a single 100% session; requires sustained runs + thresholds; flags review on drop without erasing record stars", () => {
    const storage = new MemoryStorage();
    let tick = 1_700_000_000_000;
    const store = new ProgressStore({ storage, now: () => new Date((tick += 60_000)) });
    store.create("André", { experienceMode: "adult", themeId: "studio-dark" });

    // 1st run: 100% (Sessão Perfeita!) — NOT enough for Afiado Mastery on its own
    const run1 = store.record("c1-pulso", makeSummary(10, 0, 0, 14), 80);
    if (!run1.ok) throw new Error(run1.error);
    expect(run1.review.platinum).toBe(true);
    expect(run1.progress.stars).toBe(3);
    expect(run1.consistency.isSharp).toBe(false);
    expect(run1.consistency.status).toBe("building");
    expect(run1.consistency.completedRunsCount).toBe(1);
    expect(store.mastered("c1-pulso")).toBe(false);

    // Roadmap card must NOT show Afiado/Platinum mastery after a single 100% run
    const modelAfterOne = buildRoadmapModel({
      catalog: STARTER_CURRICULUM,
      cards: store.cards(),
      lessonProgress: store.active()?.lessons ?? {},
      profileName: "André",
      experienceMode: "adult",
      streak: store.streak(),
      practiceDays: store.active()?.practiceDays ?? [],
      ownedStickers: store.stickers(),
    });
    expect(modelAfterOne.lessons[0]?.sharp).toBe(false);
    expect(modelAfterOne.lessons[0]?.platinum).toBe(false);

    // Runs 2..4: still building (< 5 runs)
    for (let i = 0; i < 3; i++) {
      const r = store.record("c1-pulso", makeSummary(9, 1, 0, 20), 80);
      if (!r.ok) throw new Error(r.error);
      expect(r.consistency.isSharp).toBe(false);
    }

    // Run 5: high accuracy (>= 92%) & low jitter (<= 35ms) -> Afiado unlocked!
    const run5 = store.record("c1-pulso", makeSummary(10, 0, 0, 18), 80);
    if (!run5.ok) throw new Error(run5.error);
    expect(run5.consistency.completedRunsCount).toBe(5);
    expect(run5.consistency.consistencyAvgPercent).toBeGreaterThanOrEqual(92);
    expect(run5.consistency.avgJitterMs).toBeLessThanOrEqual(35);
    expect(run5.consistency.isSharp).toBe(true);
    expect(run5.consistency.status).toBe("sharp");
    expect(store.mastered("c1-pulso")).toBe(true);

    // Subsequent bad runs drop rolling average below 92% -> "Enferrujou — revise!" WITHOUT erasing 3 record stars!
    store.record("c1-pulso", makeSummary(4, 0, 6, 48), 80);
    const rustyRun = store.record("c1-pulso", makeSummary(4, 0, 6, 52), 80);
    if (!rustyRun.ok) throw new Error(rustyRun.error);
    expect(rustyRun.consistency.isSharp).toBe(false);
    expect(rustyRun.consistency.needsReview).toBe(true);
    expect(rustyRun.consistency.status).toBe("rusty");
    expect(rustyRun.consistency.cardPillLabel).toContain("Enferrujou — revise!");
    expect(rustyRun.progress.stars).toBe(3); // Record stars preserved!
    expect(rustyRun.progress.bestAccuracy).toBe(100); // Record accuracy preserved!
    expect(store.mastered("c1-pulso")).toBe(false);
  });

  it("blocks adult Mastery when avg jitterMs exceeds 35ms even with >= 92% accuracy", () => {
    const shakyRuns = Array.from({ length: 5 }, (_, i) =>
      makeRun({ timestamp: i * 1000, accuracyPercent: 98, jitterMs: 42, mode: "adult" }),
    );
    const evalShaky = evaluateLessonConsistency(shakyRuns, "adult");
    expect(evalShaky.meetsAccuracyGoal).toBe(true);
    expect(evalShaky.meetsJitterGoal).toBe(false);
    expect(evalShaky.isSharp).toBe(false);
    expect(formatConsistencyEvolution(evaluateLessonConsistency([], "adult"), evalShaky)).toContain("≤35ms");
  });

  it("applies kids mastery (3 runs >= 85%) and mode-specific unlock thresholds (kids >= 1★ vs adult >= 2★)", () => {
    const kidsStore = new ProgressStore({ storage: new MemoryStorage() });
    kidsStore.create("Liz", { experienceMode: "kids", themeId: "kids-sky" });

    // Kids: 1 star (40%) immediately unlocks next lesson
    const k1 = kidsStore.record("c1-pulso", makeSummary(4, 0, 6, 30), 60);
    if (!k1.ok) throw new Error(k1.error);
    expect(k1.review.stars).toBe(1);
    expect(kidsStore.unlocked("c1-colcheias")).toBe(true);

    // Adult: 1 star (40%) does NOT unlock next lesson; 2 stars (60%+) unlocks it
    const adultStore = new ProgressStore({ storage: new MemoryStorage() });
    adultStore.create("André", { experienceMode: "adult", themeId: "studio-dark" });
    const a1 = adultStore.record("c1-pulso", makeSummary(4, 0, 6, 20), 60);
    if (!a1.ok) throw new Error(a1.error);
    expect(a1.review.stars).toBe(1);
    expect(adultStore.unlocked("c1-colcheias")).toBe(false);

    const a2 = adultStore.record("c1-pulso", makeSummary(6, 0, 4, 20), 60);
    if (!a2.ok) throw new Error(a2.error);
    expect(a2.review.stars).toBe(2);
    expect(adultStore.unlocked("c1-colcheias")).toBe(true);

    // Kids Mastery after 3 runs >= 85%
    const kidsRuns = [
      makeRun({ accuracyPercent: 85, jitterMs: 45, mode: "kids" }),
      makeRun({ accuracyPercent: 90, jitterMs: 42, mode: "kids" }),
      makeRun({ accuracyPercent: 88, jitterMs: 40, mode: "kids" }),
    ];
    expect(evaluateLessonConsistency(kidsRuns.slice(0, 2), "kids").isSharp).toBe(false);
    expect(evaluateLessonConsistency(kidsRuns, "kids").isSharp).toBe(true);
  });
});

describe("consistency engine — legacy localStorage migration & UI summary", () => {
  it("safely migrates old localStorage profiles without recentRuns while preserving stars and records", () => {
    const storage = new MemoryStorage();
    const legacySave = {
      version: 1,
      activePlayerId: "legacy-1",
      players: [
        {
          id: "legacy-1",
          name: "Baterista Antigo",
          avatar: "🥁",
          kind: "adult",
          createdAt: "2025-10-01T00:00:00Z",
          prefs: { theme: "escuro" },
          lessons: {
            "c1-pulso": {
              stars: 3,
              platinum: true,
              bestAccuracy: 100,
              attempts: 2,
              passes: 2,
              targetPasses: 1,
              bestBpm: 80,
              lastBpm: 80,
              // intentionally missing recentRuns, consistencyAvgPercent, completedRunsCount, everSharp
            },
          },
          songs: {},
          practiceDays: ["2025-10-01"],
          stickers: [],
        },
      ],
    };
    storage.set(LEARN_STORAGE_KEY, JSON.stringify(legacySave));

    const store = new ProgressStore({ storage });
    const loaded = store.active();
    expect(loaded).not.toBeNull();
    const pulso = loaded?.lessons["c1-pulso"];
    expect(pulso).toBeDefined();
    expect(pulso?.stars).toBe(3);
    expect(pulso?.bestAccuracy).toBe(100);
    expect(pulso?.recentRuns).toEqual([]);
    expect(pulso?.consistencyAvgPercent).toBe(0);
    expect(pulso?.completedRunsCount).toBe(0);
    // Legacy single-attempt progress does NOT falsely claim Mastery without rolling consistency
    expect(store.mastered("c1-pulso")).toBe(false);
    expect(sanitizeRecentRuns(undefined, "adult")).toEqual([]);
  });

  it("renders WaitResultCard with 'Sessão Perfeita!', stability label, consistency evolution, and action CTAs", () => {
    const before = evaluateLessonConsistency(
      [
        makeRun({ accuracyPercent: 84, jitterMs: 25, mode: "adult" }),
        makeRun({ accuracyPercent: 84, jitterMs: 25, mode: "adult" }),
      ],
      "adult",
    );
    const after = evaluateLessonConsistency(
      [
        makeRun({ accuracyPercent: 84, jitterMs: 25, mode: "adult" }),
        makeRun({ accuracyPercent: 84, jitterMs: 25, mode: "adult" }),
        makeRun({ accuracyPercent: 100, jitterMs: 16, mode: "adult" }),
      ],
      "adult",
    );

    const result: WaitChallengeProgress = {
      targetCycles: 16,
      completedCycles: 16,
      judgedSteps: 64,
      totalGoalSteps: 64,
      perfect: 64,
      good: 0,
      poor: 0,
      miss: 0,
      wrongHits: 0,
      combo: 64,
      maxCombo: 64,
      accuracy: 100,
      stars: 3,
      platinum: true,
      averageMs: 4,
      jitterMs: 16,
      tendency: "no tempo",
      hitDeltasMs: [16, -16],
    };

    const html = renderToStaticMarkup(
      <WaitResultCard
        title="Sequência de caixa"
        result={result}
        experienceMode="adult"
        mascotId="daddy"
        consistency={{
          before,
          after,
          isPerfectSession: true,
          nextLessonTitle: "Colcheias na caixa",
        }}
        onReplay={() => {}}
        onNextLesson={() => {}}
        onBack={() => {}}
        backLabel="← Trilha"
      />,
    );

    expect(html).toContain("Sessão Perfeita!");
    expect(html).toContain("Relógio Suíço");
    expect(html).toContain("±16ms");
    expect(html).toContain("Consistência: 84% → 89% (3/5 sessões para ficar Afiado)");
    expect(html).toContain("Repetir para firmar");
    expect(html).toContain("Próxima lição");
    // Must NOT light up permanent Afiado mastery before 5 sessions
    expect(html).not.toContain('aria-label="Afiado — Maestria comprovada por consistência"');
  });
});
