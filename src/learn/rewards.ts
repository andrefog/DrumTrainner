import { COPY, STICKERS } from "./copy";
import type { Lesson, Unit } from "./types";

export type RewardKind = "lesson-complete" | "three-stars" | "unit-unlocked" | "streak";

export type RewardEvent = {
  kind: RewardKind;
  message: string;
  mascot: string;
  stickerId: string | null;
  lessonId: string | null;
  unitId: string | null;
};

export type RewardListener = (event: RewardEvent) => void;

export class RewardBus {
  private readonly listeners = new Set<RewardListener>();

  subscribe(listener: RewardListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  emit(event: RewardEvent) {
    for (const listener of [...this.listeners]) listener(event);
  }
}

export function planRewards(input: {
  lesson: Lesson;
  minStars?: number;
  previousStars: number;
  nextStars: number;
  unlockedUnitsBefore: readonly Unit[];
  unlockedUnitsAfter: readonly Unit[];
  previousStreak: number;
  streak: number;
  ownedStickers: readonly string[];
}): { events: RewardEvent[]; stickers: string[] } {
  const stickers = [...input.ownedStickers];
  const events: RewardEvent[] = [];
  const requiredStars = input.minStars ?? input.lesson.goal.minStars;
  const justPassed = input.previousStars < requiredStars && input.nextStars >= requiredStars;
  if (justPassed) {
    events.push(event("lesson-complete", COPY.rewards.lesson(input.lesson.title), COPY.rewards.mascot.lesson, grant(stickers, input.lesson.stickerId), input.lesson.id, null));
  }
  if (input.previousStars < 3 && input.nextStars >= 3) {
    events.push(event("three-stars", COPY.rewards.three(input.lesson.title), COPY.rewards.mascot.three, grant(stickers, STICKERS.threeStars.id), input.lesson.id, null));
  }
  const before = new Set(input.unlockedUnitsBefore.map((unit) => unit.id));
  for (const unit of input.unlockedUnitsAfter) {
    if (before.has(unit.id)) continue;
    events.push(event("unit-unlocked", COPY.rewards.unit(unit.title), COPY.rewards.mascot.unit, grant(stickers, unit.unlockStickerId), null, unit.id));
  }
  if (input.previousStreak < 3 && input.streak >= 3) {
    events.push(event("streak", COPY.rewards.streak3, COPY.rewards.mascot.streak, grant(stickers, STICKERS.streak3.id), null, null));
  }
  if (input.previousStreak < 7 && input.streak >= 7) {
    events.push(event("streak", COPY.rewards.streak7, COPY.rewards.mascot.streak, grant(stickers, STICKERS.streak7.id), null, null));
  }
  return { events, stickers };
}

function grant(stickers: string[], id: string | null | undefined): string | null {
  if (!id || stickers.includes(id)) return null;
  stickers.push(id);
  return id;
}

function event(
  kind: RewardKind,
  message: string,
  mascot: string,
  stickerId: string | null,
  lessonId: string | null,
  unitId: string | null,
): RewardEvent {
  return { kind, message, mascot, stickerId, lessonId, unitId };
}
