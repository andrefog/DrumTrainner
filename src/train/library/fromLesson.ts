import { lessonMeter, lessonScore, meterLabel } from "../../learn/chart";
import type { Curriculum, Lesson } from "../../learn/types";
import { FINAL_BOSS_ID } from "../../score/finalBoss";
import type { PieceId, Score } from "../../types/score";
import type { Exercise, ExerciseCategory, ExerciseLevel } from "./build";

const BOSS_MARK = /final[\s-]?boss|chefe\s+final/i;

const FILL_BADGES = new Set(["fill", "crash", "1 tempo", "2 tempos", "1 compasso", "tons", "virada", "uníssono", "crescendo"]);
const RUDIMENT_BADGES = new Set([
  "pulse",
  "eighths",
  "rest",
  "accent",
  "simples",
  "duplos",
  "paradiddle",
  "flam",
  "acentos",
  "rlrl",
  "drag",
  "six-stroke",
]);
const FEET_BADGES = new Set(["bumbo", "pedal", "pés", "independência", "duo", "galope"]);
const HAND_PIECES = new Set<PieceId>(["snare", "tom_high", "tom_mid", "tom_floor"]);
const FOOT_PIECES = new Set<PieceId>(["kick", "hihat_pedal"]);

/** Module Final Boss lessons stay exclusive to Aprender. */
export function isFinalBossLesson(lesson: Pick<Lesson, "id" | "title" | "badge">): boolean {
  if (lesson.id === FINAL_BOSS_ID) return true;
  return BOSS_MARK.test(lesson.id) || BOSS_MARK.test(lesson.title) || BOSS_MARK.test(lesson.badge);
}

export function categoryForLesson(lesson: Lesson): ExerciseCategory {
  if (lesson.pegada) return "songs";
  if (isFillLesson(lesson)) return "fills";
  if (isRudimentLesson(lesson)) return "rudiments";
  if (isFeetLesson(lesson)) return "feet";
  return "grooves";
}

export function levelForLesson(lesson: Lesson, unitOrder: number): ExerciseLevel {
  if (lesson.goal.minStars >= 3 || lesson.bpmTarget >= 150 || unitOrder >= 9) return "Difícil";
  if (lesson.pegada) {
    if (unitOrder >= 7 && lesson.bpmTarget >= 120) return "Difícil";
    if (lesson.bpmTarget <= 95 && unitOrder <= 5) return "Fácil";
    return "Médio";
  }
  if (unitOrder <= 1) return "Fácil";
  if (unitOrder <= 3 && lesson.bpmTarget <= 100) return "Fácil";
  if (unitOrder >= 7 && lesson.bpmTarget >= 120) return "Difícil";
  return "Médio";
}

/** Builds a Treinos exercise from an Aprender lesson chart. Notes come from `lessonScore`, never a copied pattern list. */
export function exerciseFromLesson(lesson: Lesson, category: ExerciseCategory, level: ExerciseLevel): Exercise {
  const meter = lessonMeter(lesson);
  const source = lessonScore(lesson, lesson.bpmTarget);
  const score: Score = {
    ...source,
    title: lesson.title,
    bpm: lesson.bpmTarget,
    sections: [
      {
        id: lesson.id,
        name: lesson.title,
        startBar: 0,
        barCount: Math.max(1, lesson.bars),
        kind: category === "fills" ? "fill" : "groove",
      },
    ],
    notes: source.notes.map((note) => ({ ...note })),
  };
  return {
    id: lesson.id,
    category,
    level,
    title: lesson.title,
    badge: lesson.pegada ? "pegada" : lesson.badge,
    meter,
    meterLabel: meterLabel(meter),
    score,
  };
}

/**
 * New Aprender lessons that belong in free practice.
 * Skips Final Bosses and any lesson whose id is already a core Treinos drill.
 */
export function exercisesFromLearnCatalog(
  catalog: Curriculum,
  reservedIds: ReadonlySet<string>,
): Exercise[] {
  const unitOrder = new Map(catalog.units.map((unit) => [unit.id, unit.order]));
  const seen = new Set(reservedIds);
  const exercises: Exercise[] = [];
  for (const lesson of catalog.lessons) {
    if (isFinalBossLesson(lesson)) continue;
    if (seen.has(lesson.id)) continue;
    const order = unitOrder.get(lesson.unitId) ?? 1;
    exercises.push(exerciseFromLesson(lesson, categoryForLesson(lesson), levelForLesson(lesson, order)));
    seen.add(lesson.id);
  }
  return exercises;
}

function isFillLesson(lesson: Lesson): boolean {
  if (lesson.unitId === "m2") return true;
  if (FILL_BADGES.has(lesson.badge.toLowerCase())) return true;
  if (lesson.id.includes("groove") && lesson.id.includes("fill")) return false;
  const haystack = `${lesson.id} ${lesson.title}`.toLowerCase();
  return haystack.includes("virada") || haystack.includes("fill") || haystack.includes("crash");
}

function isRudimentLesson(lesson: Lesson): boolean {
  if (lesson.unitId === "m6" || lesson.unitId === "c1" || lesson.id.startsWith("c1-")) return true;
  if (RUDIMENT_BADGES.has(lesson.badge.toLowerCase())) return true;
  return lesson.pieces.length > 0 && lesson.pieces.every((piece) => HAND_PIECES.has(piece));
}

function isFeetLesson(lesson: Lesson): boolean {
  if (lesson.unitId === "m7" && lesson.id !== "m7-displaced-backbeat") return true;
  if (FEET_BADGES.has(lesson.badge.toLowerCase())) return true;
  if (lesson.id.includes("gallop") || lesson.id.includes("double-kick")) return true;
  return lesson.pieces.length > 0 && lesson.pieces.every((piece) => FOOT_PIECES.has(piece));
}
