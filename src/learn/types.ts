import type { TargetLapsByMode } from "../engine/consistency";
import type { TemplateId } from "../editor/templates";
import type { LaneId, NoteFlags, Song } from "../song/types";
import type { Hand, PieceId } from "../types/score";

export type StarRating = 0 | 1 | 2 | 3;

/** What “passar a lição” means. Kids see stars; adults may read the accuracy. */
export type GoalCriteria = {
  minStars: 1 | 2 | 3;
  /** Accuracy (0–100) that lines up with `minStars`. */
  minAccuracy: number;
  /** Passing attempts at the target BPM before the lesson counts as mastered. */
  passesAtTarget: number;
};

export type LessonMeter = readonly [number, number];

export type PatternCell = {
  /** Quarter notes from the downbeat. 0 is beat 1; 0.5 is the eighth in between. */
  quarter: number;
  lane: LaneId;
  velocity?: number;
  hand?: Hand;
  flags?: NoteFlags;
  graceHand?: Hand;
};

/** One repeating layer. `onlyBars` limits it to those 0-based bars. */
export type PatternLayer = {
  cells: readonly PatternCell[];
  onlyBars?: readonly number[];
};

export type LessonChart =
  | { kind: "template"; template: Extract<TemplateId, "kick-snare" | "rock-hats"> }
  | { kind: "pattern"; layers: readonly PatternLayer[] }
  | { kind: "slice"; song: Song };

export type Lesson = {
  id: string;
  unitId: string;
  title: string;
  description: string;
  /**
   * Medal drawn on the trail. Known ids have their own drawing;
   * any other non-empty id still renders a generic medal, so a new
   * achievement does not need a code change.
   */
  badge: string;
  /** Sticker id granted the first time the lesson is passed. */
  stickerId: string | null;
  pieces: readonly PieceId[];
  bpmMin: number;
  bpmTarget: number;
  bars: number;
  /** Opening meter. Defaults to 4/4 when omitted. */
  meter?: LessonMeter;
  /** Original rhythmic etude inspired by a well-known groove. No licensed audio. */
  pegada?: boolean;
  /** Session endurance target laps differentiated by `experienceMode` (kids: 4–8, adult: 12–16). */
  targetLaps?: TargetLapsByMode;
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
  /** Sticker granted when this unit unlocks. Null on the unit that starts open. */
  unlockStickerId: string | null;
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
