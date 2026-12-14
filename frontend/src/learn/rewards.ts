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

const LESSON_STICKER: Record<string, string> = {
  "u1-bumbo": STICKERS.bumbo.id,
  "u1-caixa": STICKERS.caixa.id,
  "u1-juntos": STICKERS.juntos.id,
  "u2-chimbal": STICKERS.chimbal.id,
  "u2-rock": STICKERS.rock.id,
  "u3-virada": STICKERS.toms.id,
  "u3-crash": STICKERS.crash.id,
};

const UNIT_STICKER: Record<string, string> = {
  u2: STICKERS.unitHats.id,
  u3: STICKERS.unitFills.id,
};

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
  const justPassed = input.previousStars < input.lesson.goal.minStars && input.nextStars >= input.lesson.goal.minStars;
  if (justPassed) {
    events.push(event("lesson-complete", COPY.rewards.lesson(input.lesson.title), COPY.rewards.mascot.lesson, grant(stickers, LESSON_STICKER[input.lesson.id]), input.lesson.id, null));
  }
  if (input.previousStars < 3 && input.nextStars >= 3) {
    events.push(event("three-stars", COPY.rewards.three(input.lesson.title), COPY.rewards.mascot.three, grant(stickers, STICKERS.threeStars.id), input.lesson.id, null));
  }
  const before = new Set(input.unlockedUnitsBefore.map((unit) => unit.id));
  for (const unit of input.unlockedUnitsAfter) {
    if (before.has(unit.id)) continue;
    events.push(event("unit-unlocked", COPY.rewards.unit(unit.title), COPY.rewards.mascot.unit, grant(stickers, UNIT_STICKER[unit.id]), null, unit.id));
  }
  if (input.previousStreak < 3 && input.streak >= 3) {
    events.push(event("streak", COPY.rewards.streak3, COPY.rewards.mascot.streak, grant(stickers, STICKERS.streak3.id), null, null));
  }
  if (input.previousStreak < 7 && input.streak >= 7) {
    events.push(event("streak", COPY.rewards.streak7, COPY.rewards.mascot.streak, grant(stickers, STICKERS.streak7.id), null, null));
  }
  return { events, stickers };
}

function grant(stickers: string[], id: string | undefined): string | null {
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
