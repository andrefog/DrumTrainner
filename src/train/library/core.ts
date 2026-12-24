import { FEET } from "./feet";
import { FILLS } from "./fills";
import { GROOVES } from "./grooves";
import { RUDIMENTS } from "./rudiments";
import type { Exercise } from "./build";

/** Original free-practice catalog. Learn wraps these drills; keep this module free of Aprender imports. */
export const CORE_EXERCISES: readonly Exercise[] = [...GROOVES, ...FILLS, ...RUDIMENTS, ...FEET];

export const CORE_EXERCISE_IDS: ReadonlySet<string> = new Set(CORE_EXERCISES.map((exercise) => exercise.id));

const CORE_BY_ID = new Map(CORE_EXERCISES.map((exercise) => [exercise.id, exercise]));

export function coreExerciseById(id: string): Exercise | undefined {
  return CORE_BY_ID.get(id);
}
