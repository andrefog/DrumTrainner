import { describe, expect, it } from "vitest";
import { STARTER_CURRICULUM } from "../../content";
import { STICKERS } from "../../copy";
import { loadCurriculum, unitCards } from "../../curriculum";
import type { LessonProgress } from "../../progress";
import type { Lesson, Unit } from "../../types";
import {
  buildCubicBezierSegment,
  buildRoadmapModel,
  buildSmoothSCurve,
  computeCheckpointStatus,
  computeProfileInitials,
  computeWeeklyActivity,
  extractLessonPreviewPattern,
} from "./roadmapModel";

function progressEntry(overrides: Partial<LessonProgress> = {}): LessonProgress {
  return {
    stars: 2,
    bestAccuracy: 88,
    attempts: 1,
    passes: 1,
    targetPasses: 1,
    bestBpm: 80,
    lastBpm: 80,
    ...overrides,
  };
}

describe("roadmap view-model", () => {
  it("maps starter curriculum chapters, lessons, and initial locked checkpoints", () => {
    const model = buildRoadmapModel({
      catalog: STARTER_CURRICULUM,
      cards: unitCards(STARTER_CURRICULUM, {}),
      lessonProgress: {},
      profileName: "Liz",
      streak: { streak: 0, practicedToday: false, totalDays: 0 },
      practiceDays: [],
      ownedStickers: [],
      todayIso: "2026-12-18",
    });

    expect(model.profileName).toBe("Liz");
    expect(model.profileInitials).toBe("LI");
    expect(model.chapters).toHaveLength(4);
    expect(model.lessons).toHaveLength(9);
    // 9 lessons + 4 unit checkpoints = 13 ordered board items
    expect(model.boardItems).toHaveLength(13);

    expect(model.activeLessonId).toBe("c1-pulso");
    expect(model.nextLesson?.id).toBe("c1-pulso");
    expect(model.lessons[0]).toMatchObject({
      code: "01.1",
      unlocked: true,
      passed: false,
      status: "active",
    });
    expect(model.lessons[1]).toMatchObject({
      code: "01.2",
      unlocked: false,
      status: "locked",
    });

    // Chapter 1 starts open -> its checkpoint is "available"; chapters 2..4 are locked
    expect(model.chapters.map((c) => c.checkpoint.status)).toEqual([
      "available",
      "locked",
      "locked",
      "locked",
    ]);
    expect(model.chapters.map((c) => c.checkpoint.code)).toEqual(["AV1", "AV2", "AV3", "CERT"]);
    expect(model.chapters.map((c) => c.checkpoint.rewardKind)).toEqual([
      "chest",
      "medal",
      "medal",
      "trophy",
    ]);
    expect(model.stats.completedLessons).toBe(0);
    expect(model.stats.maxStars).toBe(27);
    expect(model.stats.practicedRows).toHaveLength(0);
  });

  it("advances progress, unlocks next chapter, and marks completed checkpoints", () => {
    const stars = {
      "c1-pulso": 3,
      "c1-colcheias": 2,
      "c1-pausas": 2,
      "c1-acentos": 3,
    };
    const lessonProgress: Record<string, LessonProgress> = {
      "c1-pulso": progressEntry({ stars: 3, bestAccuracy: 96, attempts: 2, passes: 2 }),
      "c1-colcheias": progressEntry({ stars: 2, bestAccuracy: 82, attempts: 1, passes: 1 }),
      "c1-pausas": progressEntry({ stars: 2, bestAccuracy: 80, attempts: 1, passes: 1 }),
      "c1-acentos": progressEntry({ stars: 3, bestAccuracy: 94, attempts: 2, passes: 2 }),
    };

    const model = buildRoadmapModel({
      catalog: STARTER_CURRICULUM,
      cards: unitCards(STARTER_CURRICULUM, stars),
      lessonProgress,
      profileName: "André Fog",
      streak: { streak: 4, practicedToday: true, totalDays: 6 },
      practiceDays: ["2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"],
      ownedStickers: [STICKERS.caixa.id, STICKERS.bumbo.id],
      todayIso: "2026-12-18",
    });

    expect(model.profileInitials).toBe("AF");
    expect(model.chapters[0].complete).toBe(true);
    expect(model.chapters[0].progressPct).toBe(100);
    expect(model.chapters[0].checkpoint.status).toBe("completed");
    expect(model.chapters[0].checkpoint.completed).toBe(true);
    expect(model.chapters[0].checkpoint.stickerId).toBe(STICKERS.bumbo.id);

    // Chapter 2 unlocked, next active lesson is c2-dupla
    expect(model.chapters[1].unlocked).toBe(true);
    expect(model.chapters[1].checkpoint.status).toBe("available");
    expect(model.chapters[2].checkpoint.status).toBe("locked");
    expect(model.activeLessonId).toBe("c2-dupla");

    expect(model.stats.completedLessons).toBe(4);
    expect(model.stats.totalStars).toBe(10);
    expect(model.stats.avgAccuracy).toBe(88);
    expect(model.stats.bestAccuracy).toBe(96);
    expect(model.stats.totalAttempts).toBe(6);
    expect(model.stats.practicedRows).toHaveLength(4);
    expect(model.stickers.filter((s) => s.owned)).toHaveLength(2);

    // Achievements reflect real progress
    const firstStep = model.achievements.find((a) => a.id === "ach-first-lesson");
    const precision = model.achievements.find((a) => a.id === "ach-precision");
    const mod1 = model.achievements.find((a) => a.id === "ach-chapter-c1");
    expect(firstStep?.unlocked).toBe(true);
    expect(precision?.unlocked).toBe(true);
    expect(mod1?.unlocked).toBe(true);
  });

  it("computes checkpoint status transitions deterministically", () => {
    expect(computeCheckpointStatus(false, false)).toBe("locked");
    expect(computeCheckpointStatus(false, true)).toBe("available");
    expect(computeCheckpointStatus(true, true)).toBe("completed");
    expect(computeCheckpointStatus(true, false)).toBe("completed");
  });

  it("extracts structured 1-bar preview patterns for every starter lesson and falls back cleanly on empty charts", () => {
    for (const lesson of STARTER_CURRICULUM.lessons) {
      const preview = extractLessonPreviewPattern(lesson);
      expect(preview.notes.length).toBeGreaterThan(0);
      expect([8, 16]).toContain(preview.stepsPerBar);
    }

    // c4-virada should pick the tom fill bar so toms appear in its 1-bar preview
    const virada = STARTER_CURRICULUM.lessons.find((l) => l.id === "c4-virada")!;
    const viradaPreview = extractLessonPreviewPattern(virada);
    expect(viradaPreview.notes.some((n) => n.pieceId === "tom_high")).toBe(true);

    // Fallback when a slice lesson has no notes
    const emptyLesson: Lesson = {
      id: "empty-test",
      unitId: "u1",
      title: "Sem notas",
      description: "Teste fallback",
      badge: "pulse",
      stickerId: null,
      pieces: ["snare"],
      bpmMin: 60,
      bpmTarget: 80,
      bars: 1,
      chart: {
        kind: "slice",
        song: {
          version: 1,
          title: "Vazia",
          artist: "Teste",
          resolution: 480,
          offsetMs: 0,
          tempo: [{ tick: 0, bpm: 80 }],
          timeSignatures: [{ tick: 0, numerator: 4, denominator: 4 }],
          sections: [],
          notes: [],
        },
      },
      goal: { minStars: 2, minAccuracy: 70, passesAtTarget: 1 },
      callAndResponse: true,
      requires: [],
    };
    expect(extractLessonPreviewPattern(emptyLesson)).toEqual({ notes: [], stepsPerBar: 8 });
  });

  it("computes real Mon-Sun weekly activity and handles single-unit custom curricula", () => {
    // 2026-12-18 is a Friday (Mon=14, Tue=15, Wed=16, Thu=17, Fri=18, Sat=19, Sun=20)
    const week = computeWeeklyActivity(["2026-12-14", "2026-12-18"], "2026-12-18");
    expect(week).toHaveLength(7);
    expect(week[0]).toMatchObject({ label: "Seg", isoDate: "2026-12-14", practiced: true, isToday: false });
    expect(week[4]).toMatchObject({ label: "Sex", isoDate: "2026-12-18", practiced: true, isToday: true });
    expect(week[5]).toMatchObject({ label: "Sáb", practiced: false, isToday: false });

    const lesson: Lesson = {
      id: "solo",
      unitId: "u",
      title: "Única",
      description: "Lição única",
      badge: "pulse",
      stickerId: null,
      pieces: ["snare"],
      bpmMin: 70,
      bpmTarget: 90,
      bars: 1,
      chart: { kind: "pattern", layers: [{ cells: [{ quarter: 0, lane: "snare" }] }] },
      goal: { minStars: 2, minAccuracy: 70, passesAtTarget: 1 },
      callAndResponse: true,
      requires: [],
    };
    const unit: Unit = {
      id: "u",
      title: "Módulo Único",
      description: "Teste",
      order: 1,
      lessonIds: ["solo"],
      unlockStickerId: null,
    };
    const custom = loadCurriculum([unit], [lesson]);
    const model = buildRoadmapModel({
      catalog: custom,
      cards: unitCards(custom, { solo: 3 }),
      lessonProgress: { solo: progressEntry({ stars: 3, bestAccuracy: 100 }) },
      profileName: "",
      streak: { streak: 1, practicedToday: true, totalDays: 1 },
      practiceDays: ["2026-12-18"],
      ownedStickers: [],
      todayIso: "2026-12-18",
    });

    expect(model.profileInitials).toBe("DT");
    expect(model.activeLessonId).toBeNull();
    expect(model.chapters[0].checkpoint.code).toBe("CERT");
    expect(model.chapters[0].checkpoint.rewardKind).toBe("trophy");
    expect(model.chapters[0].checkpoint.completed).toBe(true);
  });

  it("builds valid SVG S-curve and Bezier connector paths and initials", () => {
    expect(buildSmoothSCurve([])).toBe("");
    expect(buildSmoothSCurve([{ x: 10, y: 20 }])).toBe("");
    expect(
      buildSmoothSCurve([
        { x: 100, y: 200 },
        { x: 300, y: 340 },
      ]),
    ).toBe("M 100 200 C 200 200, 200 340, 300 340");

    expect(buildCubicBezierSegment({ x: 100, y: 200 }, { x: 400, y: 300 })).toBe(
      "M 100 200 C 238 200, 262 300, 400 300",
    );

    expect(computeProfileInitials("André")).toBe("AN");
    expect(computeProfileInitials("Maria Clara")).toBe("MC");
    expect(computeProfileInitials("   ")).toBe("DT");
  });
});
