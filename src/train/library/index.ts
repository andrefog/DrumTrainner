import type { Note } from "../../types/score";
import { STARTER_CURRICULUM } from "../../learn/content";
import { starsFor, type Exercise, type ExerciseCategory, type ExerciseLevel } from "./build";
import { CORE_EXERCISES, CORE_EXERCISE_IDS } from "./core";
import { exercisesFromLearnCatalog } from "./fromLesson";

export type { Exercise, ExerciseCategory, ExerciseLevel } from "./build";
export { starsFor } from "./build";
export { CORE_EXERCISES, CORE_EXERCISE_IDS, coreExerciseById } from "./core";
export { isFinalBossLesson } from "./fromLesson";

export const EXERCISE_CATEGORIES: { id: ExerciseCategory; title: string; subtitle: string }[] = [
  { id: "grooves", title: "Ritmos", subtitle: "Grooves" },
  { id: "fills", title: "Viradas", subtitle: "Passagens" },
  { id: "rudiments", title: "Mãozinhas", subtitle: "Rudimentos" },
  { id: "feet", title: "Pezinhos", subtitle: "Pedais" },
  { id: "songs", title: "Pegadas", subtitle: "Músicas" },
];

const LEARN_EXERCISES = exercisesFromLearnCatalog(STARTER_CURRICULUM, CORE_EXERCISE_IDS);

export const EXERCISES: readonly Exercise[] = [...CORE_EXERCISES, ...LEARN_EXERCISES];

const BY_ID = new Map(EXERCISES.map((exercise) => [exercise.id, exercise]));

export function exerciseById(id: string): Exercise | undefined {
  return BY_ID.get(id);
}

export type ExerciseCard = {
  id: string;
  category: ExerciseCategory;
  title: string;
  badge: string;
  difficulty: ExerciseLevel;
  bpm: number;
  meterLabel: string;
  stars: 1 | 2 | 3;
  notes: Note[];
  quarters: number;
};

export function exerciseCards(): ExerciseCard[] {
  return EXERCISES.map((exercise) => ({
    id: exercise.id,
    category: exercise.category,
    title: exercise.title,
    badge: exercise.badge,
    difficulty: exercise.level,
    bpm: exercise.score.bpm,
    meterLabel: exercise.meterLabel,
    stars: starsFor(exercise.level),
    notes: exercise.score.notes.filter((note) => note.bar === 0).slice(0, 16),
    quarters: exercise.score.timeSignature[0],
  }));
}

export function filterExercises(category: ExerciseCategory | "all", level: ExerciseLevel | "all"): ExerciseCard[] {
  return exerciseCards().filter((card) => {
    if (category !== "all" && card.category !== category) return false;
    if (level !== "all" && card.difficulty !== level) return false;
    return true;
  });
}
