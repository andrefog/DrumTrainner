import { STICKERS } from "../copy";
import type { UnitCard } from "../types";

export type TrailNode = {
  lessonId: string;
  title: string;
  description: string;
  badge: string;
  stars: UnitCard["lessons"][number]["stars"];
  unlocked: boolean;
  earned: boolean;
  unitId: string;
  unitTitle: string;
};

export type TrailUnit = {
  id: string;
  title: string;
  unlocked: boolean;
  complete: boolean;
  nodes: TrailNode[];
};

export type TrailSticker = {
  id: string;
  name: string;
  owned: boolean;
};

export type TrailModel = {
  name: string;
  streak: number;
  units: TrailUnit[];
  nodes: TrailNode[];
  stickers: TrailSticker[];
  /** First achievement the child can play and has not passed yet. */
  nextLessonId: string | null;
};

export function buildTrail(
  cards: readonly UnitCard[],
  info: { name: string; streak: number; ownedStickers: readonly string[] },
): TrailModel {
  const owned = new Set(info.ownedStickers);
  const units = cards.map((card) => ({
    id: card.unit.id,
    title: card.unit.title,
    unlocked: card.unlocked,
    complete: card.complete,
    nodes: card.lessons.map((lesson) => toNode(card, lesson)),
  }));
  const nodes = units.flatMap((unit) => unit.nodes);
  return {
    name: info.name,
    streak: info.streak,
    units,
    nodes,
    stickers: Object.values(STICKERS).map((sticker) => ({
      id: sticker.id,
      name: sticker.name,
      owned: owned.has(sticker.id),
    })),
    nextLessonId: nodes.find((node) => node.unlocked && !node.earned)?.lessonId ?? null,
  };
}

function toNode(card: UnitCard, lesson: UnitCard["lessons"][number]): TrailNode {
  return {
    lessonId: lesson.lesson.id,
    title: lesson.lesson.title,
    description: lesson.lesson.description,
    badge: lesson.lesson.badge,
    stars: lesson.stars,
    unlocked: lesson.unlocked,
    earned: lesson.passed,
    unitId: card.unit.id,
    unitTitle: card.unit.title,
  };
}
