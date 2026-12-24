import { describe, expect, it } from "vitest";
import { EXERCISES, exerciseById, filterExercises } from "./index";
import { exerciseProblems } from "./validate";

describe("exercise library", () => {
  it("parses every exercise into a known meter and known lanes", () => {
    const ids = new Set<string>();
    expect(EXERCISES.length).toBeGreaterThan(30);
    for (const exercise of EXERCISES) {
      expect(ids.has(exercise.id), exercise.id).toBe(false);
      ids.add(exercise.id);
      expect(exerciseProblems(exercise), exercise.id).toEqual([]);
      expect(exerciseById(exercise.id)?.score.title).toBe(exercise.title);
    }
  });

  it("covers the groove families in fácil and médio, and the other categories", () => {
    const grooves = EXERCISES.filter((item) => item.category === "grooves").map((item) => item.badge);
    for (const badge of ["rock", "semicolcheias", "meio-tempo", "disco", "funk", "shuffle", "bossa", "samba", "valsa", "6/8"]) {
      expect(grooves.filter((item) => item === badge).length).toBeGreaterThanOrEqual(2);
    }
    expect(EXERCISES.some((item) => item.category === "fills" && item.level === "Difícil")).toBe(true);
    expect(EXERCISES.some((item) => item.id === "flam-facil")).toBe(true);
    expect(EXERCISES.some((item) => item.id === "hat-pedal-facil")).toBe(true);
    expect(filterExercises("feet", "Fácil").every((card) => card.category === "feet" && card.difficulty === "Fácil")).toBe(true);
    expect(EXERCISES.some((item) => item.category === "songs" && item.id === "pegada-billie-jean")).toBe(true);
    expect(filterExercises("songs", "all").every((card) => card.category === "songs")).toBe(true);
  });
});
