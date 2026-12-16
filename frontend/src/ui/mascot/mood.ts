/** Faces on the Infantil play mascot. Frustrated is a short miss reaction. */
export type AccuracyExpression = "normal" | "animated" | "nervous" | "rock";
export type MascotExpression = AccuracyExpression | "frustrated";

export const PLAY_MASCOTS = ["liz", "hedgehog", "metalhead"] as const;
export type PlayMascotId = (typeof PLAY_MASCOTS)[number];

/** Below this many graded notes the face stays normal, even if accuracy() is 100. */
export const GRADED_BEFORE_MOOD = 4;
/** Red zone. */
export const NERVOUS_BELOW = 30;
/** Animated from here up to, but not including, the rock band. */
export const ANIMATED_FROM = 70;
export const ROCK_FROM = 90;
/** How long the miss face stays up. */
export const FRUSTRATED_MS = 2000;
/**
 * Soonest a later miss may change the face again.
 * The 2s reaction plus a short gap, so a streak does not strobe.
 */
export const MISS_COOLDOWN_MS = 2800;

export type MoodClock = {
  shown: MascotExpression;
  /** Face from before the miss, used when the accuracy band does not move. */
  restore: AccuracyExpression;
  /** Accuracy band at the moment the miss face appeared. */
  captured: AccuracyExpression;
  holdUntil: number;
  missUnlockAt: number;
  seenMisses: number;
};

export function accuracyExpression(accuracy: number, graded: number): AccuracyExpression {
  if (graded < GRADED_BEFORE_MOOD) return "normal";
  if (accuracy >= ROCK_FROM) return "rock";
  if (accuracy >= ANIMATED_FROM) return "animated";
  if (accuracy < NERVOUS_BELOW) return "nervous";
  return "normal";
}

export function initialMood(): MoodClock {
  return {
    shown: "normal",
    restore: "normal",
    captured: "normal",
    holdUntil: 0,
    missUnlockAt: 0,
    seenMisses: 0,
  };
}

export function stepMood(
  prev: MoodClock,
  now: number,
  accuracy: number,
  graded: number,
  misses: number,
): MoodClock {
  if (misses < prev.seenMisses) return { ...initialMood(), seenMisses: misses };

  const band = accuracyExpression(accuracy, graded);
  const missed = misses > prev.seenMisses;
  const holding = prev.shown === "frustrated" && now < prev.holdUntil;

  if (missed && !holding && now >= prev.missUnlockAt) {
    const before: AccuracyExpression = prev.shown === "frustrated" ? prev.restore : prev.shown;
    return {
      shown: "frustrated",
      restore: before,
      captured: before,
      holdUntil: now + FRUSTRATED_MS,
      missUnlockAt: now + MISS_COOLDOWN_MS,
      seenMisses: misses,
    };
  }

  if (holding) return { ...prev, seenMisses: misses };

  if (prev.shown === "frustrated") {
    const back = band !== prev.captured ? band : prev.restore;
    return {
      shown: back,
      restore: back,
      captured: back,
      holdUntil: prev.holdUntil,
      missUnlockAt: prev.missUnlockAt,
      seenMisses: misses,
    };
  }

  if (prev.shown !== band) {
    return { ...prev, shown: band, restore: band, captured: band, seenMisses: misses };
  }
  return { ...prev, seenMisses: misses };
}

export function pickPlayMascot(random: () => number = Math.random): PlayMascotId {
  const index = Math.min(PLAY_MASCOTS.length - 1, Math.floor(random() * PLAY_MASCOTS.length));
  return PLAY_MASCOTS[index] ?? "liz";
}
