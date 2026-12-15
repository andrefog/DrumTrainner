import type { TemplateId } from "../editor/templates";
import type { LaneId } from "../song/types";
import type { PieceId } from "../types/score";

export type StarRating = 0 | 1 | 2 | 3;

/** What “passar a lição” means. Kids see stars; adults may read the accuracy. */
export type GoalCriteria = {
  minStars: 1 | 2 | 3;
  /** Accuracy (0–100) that lines up with `minStars`. */
  minAccuracy: number;
  /** Passing attempts at the target BPM before the lesson counts as mastered. */
  passesAtTarget: number;
};

export type PatternCell = {
  /** Quarter notes from the downbeat. 0 is beat 1 in 4/4; 0.5 is the eighth in between. */
  quarter: number;
  lane: LaneId;
  velocity?: number;
};

/** One repeating layer. `onlyBars` limits it to those 0-based bars. */
export type PatternLayer = {
  cells: readonly PatternCell[];
  onlyBars?: readonly number[];
};

export type LessonChart =
  | { kind: "template"; template: Extract<TemplateId, "kick-snare" | "rock-hats"> }
  | { kind: "pattern"; layers: readonly PatternLayer[] };

export type Lesson = {
  id: string;
  unitId: string;
  title: string;
  description: string;
  pieces: readonly PieceId[];
  bpmMin: number;
  bpmTarget: number;
  bars: number;
  chart: LessonChart;
  goal: GoalCriteria;
  /** When set, the UI can run ouvir → sua vez → resultado. */
  callAndResponse: boolean;
  /** Lesson ids that must be passed. The unit gate is separate. */
  requires: readonly string[];
};

export type Unit = {
  id: string;
  title: string;
  description: string;
  order: number;
  lessonIds: readonly string[];
};

export type Curriculum = {
  units: readonly Unit[];
  lessons: readonly Lesson[];
};

export type LessonCard = {
  lesson: Lesson;
  unlocked: boolean;
  stars: StarRating;
  passed: boolean;
};

export type UnitCard = {
  unit: Unit;
  unlocked: boolean;
  complete: boolean;
  lessons: LessonCard[];
};
