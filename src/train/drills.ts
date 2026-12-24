export { exerciseCards } from "./library";
export type { ExerciseCategory as DrillCategoryId, ExerciseLevel as DrillDifficulty } from "./library";

import { EXERCISE_CATEGORIES, exerciseCards } from "./library";
import type { ExerciseCategory } from "./library";

export const DRILL_CATEGORIES = EXERCISE_CATEGORIES;

export function drillsIn(category: ExerciseCategory) {
  return exerciseCards().filter((card) => card.category === category);
}
