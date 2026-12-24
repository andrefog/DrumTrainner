import { describe, expect, it } from "vitest";
import { lessonScore } from "../../learn/chart";
import { STARTER_CURRICULUM } from "../../learn/content";
import { FINAL_BOSS_ID } from "../../score/finalBoss";
import { CORE_EXERCISE_IDS, CORE_EXERCISES } from "./core";
import { categoryForLesson, isFinalBossLesson } from "./fromLesson";
import { EXERCISES, exerciseById } from "./index";
import { exerciseProblems } from "./validate";

const ORIGINAL_IDS = [
  "rock-8-facil",
  "rock-8-medio",
  "rock-16-facil",
  "rock-16-medio",
  "halftime-facil",
  "halftime-medio",
  "disco-facil",
  "disco-medio",
  "funk-facil",
  "funk-medio",
  "shuffle-facil",
  "shuffle-medio",
  "bossa-facil",
  "bossa-medio",
  "samba-facil",
  "samba-medio",
  "valsa-facil",
  "valsa-medio",
  "seis-facil",
  "seis-medio",
  "fill-1-facil",
  "fill-2-medio",
  "fill-bar-dificil",
  "fill-toms-medio",
  "fill-crash-facil",
  "single-facil",
  "single-medio",
  "double-facil",
  "double-medio",
  "paradiddle-facil",
  "paradiddle-medio",
  "flam-facil",
  "flam-medio",
  "accent-facil",
  "accent-medio",
  "kick-pulse-facil",
  "kick-8-medio",
  "kick-sync-medio",
  "hat-pedal-facil",
  "hat-pedal-medio",
  "kick-snare-facil",
  "kick-snare-medio",
] as const;

describe("Treinos catalog from Aprender", () => {
  it("keeps the 42 original ids once and never duplicates an exercise id", () => {
    expect(ORIGINAL_IDS).toHaveLength(42);
    expect(CORE_EXERCISES.map((exercise) => exercise.id)).toEqual([...ORIGINAL_IDS]);
    const ids = EXERCISES.map((exercise) => exercise.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ORIGINAL_IDS) {
      expect(ids.filter((item) => item === id)).toHaveLength(1);
      expect(exerciseById(id)?.id).toBe(id);
    }
  });

  it("adds every new non-boss Aprender lesson and skips lessons that already wrap a Treinos drill", () => {
    const bosses = STARTER_CURRICULUM.lessons.filter((lesson) => isFinalBossLesson(lesson));
    const expectedNew = STARTER_CURRICULUM.lessons.filter(
      (lesson) => !isFinalBossLesson(lesson) && !CORE_EXERCISE_IDS.has(lesson.id),
    );
    expect(expectedNew.length).toBeGreaterThan(0);
    for (const lesson of expectedNew) {
      const exercise = exerciseById(lesson.id);
      expect(exercise, lesson.id).toBeDefined();
      expect(exercise?.title).toBe(lesson.title);
      expect(exercise?.score.bpm).toBe(lesson.bpmTarget);
      const source = lessonScore(lesson, lesson.bpmTarget);
      expect(exercise?.score.notes.map(stamp)).toEqual(source.notes.map(stamp));
    }
    for (const lesson of STARTER_CURRICULUM.lessons) {
      if (CORE_EXERCISE_IDS.has(lesson.id)) {
        expect(CORE_EXERCISES.some((exercise) => exercise.id === lesson.id)).toBe(true);
      }
    }
    expect(EXERCISES).toHaveLength(CORE_EXERCISES.length + expectedNew.length);
    expect(bosses.every((lesson) => exerciseById(lesson.id) == null || CORE_EXERCISE_IDS.has(lesson.id))).toBe(true);
  });

  it("keeps every Final Boss out of EXERCISES", () => {
    expect(EXERCISES.some((exercise) => exercise.id === FINAL_BOSS_ID)).toBe(false);
    expect(EXERCISES.filter((exercise) => isFinalBossLesson(exercise))).toHaveLength(0);
    expect(STARTER_CURRICULUM.lessons.filter((lesson) => isFinalBossLesson(lesson) && exerciseById(lesson.id))).toHaveLength(0);
    expect(
      EXERCISES.some(
        (exercise) =>
          /final[\s-]?boss|chefe\s+final/i.test(exercise.id) ||
          /final[\s-]?boss|chefe\s+final/i.test(exercise.title) ||
          /final[\s-]?boss|chefe\s+final/i.test(exercise.badge),
      ),
    ).toBe(false);
  });

  it("puts every Pegada de Música in the songs category", () => {
    const pegadas = STARTER_CURRICULUM.lessons.filter((lesson) => lesson.pegada && !isFinalBossLesson(lesson));
    expect(pegadas).toHaveLength(23);
    for (const lesson of pegadas) {
      expect(categoryForLesson(lesson)).toBe("songs");
      expect(exerciseById(lesson.id)?.category).toBe("songs");
      expect(exerciseById(lesson.id)?.badge).toBe("pegada");
    }
    expect(EXERCISES.filter((exercise) => exercise.category === "songs")).toHaveLength(pegadas.length);
    expect(EXERCISES.filter((exercise) => exercise.category === "songs").every((exercise) => exercise.badge === "pegada")).toBe(
      true,
    );
    expect(exerciseById("m1-arena-kick")?.category).toBe("grooves");
    expect(exerciseById("m3-groove-16-fill")?.category).toBe("grooves");
    expect(exerciseById("m3-fill-16")?.category).toBe("fills");
    expect(exerciseById("c1-pulso")?.category).toBe("rudiments");
    expect(exerciseById("m8-double-kick")?.category).toBe("feet");
  });

  it("validates every exercise, including the Aprender additions", () => {
    for (const exercise of EXERCISES) {
      expect(exerciseProblems(exercise), exercise.id).toEqual([]);
      expect(["Fácil", "Médio", "Difícil"]).toContain(exercise.level);
      expect(exercise.meterLabel).toBe(`${exercise.meter[0]}/${exercise.meter[1]}`);
    }
  });
});

function stamp(note: { bar: number; t: number; piece: string; vel?: number }): string {
  return `${note.bar}:${note.t}:${note.piece}:${note.vel ?? 100}`;
}
