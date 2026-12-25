import { STAR_RULES } from "./stars";
import { lessonSong, piecesInSong } from "./chart";
import { getEnchorPegadaOverride } from "./enchorPegadas";
import { chartFromExercises } from "./fromExercise";
import type { GoalCriteria, Lesson, LessonChart, LessonMeter, Unit } from "./types";

export type LessonDraft = {
  id: string;
  title: string;
  description: string;
  badge: string;
  bpmMin: number;
  bpmTarget: number;
  bars?: number;
  meter?: LessonMeter;
  pegada?: boolean;
  stickerId?: string | null;
  chart?: LessonChart;
  from?: string | readonly string[];
  callAndResponse?: boolean;
  requires?: readonly string[];
  minStars?: 1 | 2 | 3;
  passesAtTarget?: number;
  targetLaps?: Lesson["targetLaps"];
};

export function goal(minStars: 1 | 2 | 3, passesAtTarget = 1): GoalCriteria {
  return { minStars, minAccuracy: STAR_RULES[minStars], passesAtTarget };
}

export function defineLesson(unitId: string, draft: LessonDraft, previousId: string | null): Lesson {
  const enchor = draft.pegada ? getEnchorPegadaOverride(draft.id) : null;
  const built = !enchor && draft.from ? chartFromExercises(Array.isArray(draft.from) ? draft.from : [draft.from]) : null;
  const chart = enchor?.chart ?? draft.chart ?? built?.chart;
  if (!chart) throw new Error(`Lição ${draft.id} sem partitura`);
  const meter = enchor?.meter ?? draft.meter ?? built?.meter;
  const lesson: Lesson = {
    id: draft.id,
    unitId,
    title: draft.title,
    description: draft.description,
    badge: draft.badge,
    stickerId: draft.stickerId ?? null,
    pieces: [],
    bpmMin: enchor?.bpmMin ?? draft.bpmMin,
    bpmTarget: enchor?.bpmTarget ?? draft.bpmTarget,
    bars: enchor?.bars ?? draft.bars ?? built?.bars ?? 2,
    chart,
    goal: goal(draft.minStars ?? 2, draft.passesAtTarget ?? 1),
    callAndResponse: draft.callAndResponse ?? true,
    requires: draft.requires ?? (previousId ? [previousId] : []),
    targetLaps: draft.targetLaps ?? { kids: 4, adult: 12 },
  };
  if (meter) lesson.meter = meter;
  if (draft.pegada) lesson.pegada = true;
  return { ...lesson, pieces: piecesInSong(lessonSong(lesson)) };
}

export function defineModule(
  unit: Omit<Unit, "lessonIds">,
  drafts: readonly LessonDraft[],
): { unit: Unit; lessons: Lesson[] } {
  const lessons: Lesson[] = [];
  let previous: string | null = null;
  for (const draft of drafts) {
    const lesson = defineLesson(unit.id, draft, previous);
    lessons.push(lesson);
    previous = lesson.id;
  }
  return {
    unit: { ...unit, lessonIds: lessons.map((lesson) => lesson.id) },
    lessons,
  };
}
