/** Faces on the Infantil play mascot. Frustrated is a short miss reaction. */
export type MeterExpression = "normal" | "animated" | "nervous" | "rock";
export type MascotExpression = MeterExpression | "frustrated";

export const PLAY_MASCOTS = [
  "liz",
  "hedgehog",
  "metalhead",
  "daddy",
  "gwen",
  "bunny",
  "filipe",
  "lion",
  "tomas",
] as const;
export type PlayMascotId = (typeof PLAY_MASCOTS)[number];
/** Profile mascot assignment: either a fixed character or per-session random pick. */
export type MascotChoice = PlayMascotId | "random";

/** Rock-meter for the face only. It does not score and it does not end the song. */
export const METER_START = 50;
export const METER_MIN = 0;
export const METER_MAX = 100;
/** Red zone. */
export const NERVOUS_BELOW = 30;
/** Animated from here up to, but not including, the rock band. */
export const ANIMATED_FROM = 70;
export const ROCK_FROM = 90;
/** Final accuracy strictly below this percentage forces the frustrated mood on Summary. */
export const SUMMARY_FRUSTRATED_BELOW = 10;
/** How long the miss face stays up. */
export const FRUSTRATED_MS = 2000;
/**
 * Soonest a later miss may change the face again.
 * The 2s reaction plus a short gap, so a streak does not strobe.
 */
export const MISS_COOLDOWN_MS = 2800;

export type MeterClock = {
  value: number;
  seenHits: number;
  seenMisses: number;
};

export type MoodClock = {
  shown: MascotExpression;
  holdUntil: number;
  missUnlockAt: number;
  seenMisses: number;
};

export function initialMeter(): MeterClock {
  return { value: METER_START, seenHits: 0, seenMisses: 0 };
}

/** One point per new hit, one point per new miss, clamped. A count going backwards is a new session. */
export function stepMeter(prev: MeterClock, hits: number, misses: number): MeterClock {
  if (hits < prev.seenHits || misses < prev.seenMisses) {
    return { value: METER_START, seenHits: Math.max(0, hits), seenMisses: Math.max(0, misses) };
  }
  const gained = hits - prev.seenHits;
  const lost = misses - prev.seenMisses;
  const afterHits = Math.min(METER_MAX, prev.value + gained);
  const value = Math.max(METER_MIN, afterHits - lost);
  return { value, seenHits: hits, seenMisses: misses };
}

export function meterExpression(meter: number): MeterExpression {
  if (meter >= ROCK_FROM) return "rock";
  if (meter >= ANIMATED_FROM) return "animated";
  if (meter < NERVOUS_BELOW) return "nervous";
  return "normal";
}

/**
 * Mascot mood on the end-of-song Summary screen.
 * Follows the exact gameplay percentage bands, plus forces `"frustrated"` when accuracy < 10%.
 */
export function summaryMascotExpression(accuracy: number): MascotExpression {
  const safe = Number.isFinite(accuracy) ? accuracy : 0;
  if (safe < SUMMARY_FRUSTRATED_BELOW) return "frustrated";
  return meterExpression(safe);
}

/** Bar color for the same meter. Full is the yellow rock zone plus a glow. */
export type MeterZone = "low" | "mid" | "high" | "full";

export function meterZone(meter: number): MeterZone {
  if (meter >= METER_MAX) return "full";
  if (meter >= ROCK_FROM) return "high";
  if (meter < NERVOUS_BELOW) return "low";
  return "mid";
}

export function initialMood(): MoodClock {
  return {
    shown: "normal",
    holdUntil: 0,
    missUnlockAt: 0,
    seenMisses: 0,
  };
}

/** Frustrated for 2s, then the face of the meter as it stands now. */
export function stepMood(prev: MoodClock, now: number, meter: number, misses: number): MoodClock {
  if (misses < prev.seenMisses) return { ...initialMood(), seenMisses: misses };

  const band = meterExpression(meter);
  const missed = misses > prev.seenMisses;
  const holding = prev.shown === "frustrated" && now < prev.holdUntil;

  if (missed && !holding && now >= prev.missUnlockAt) {
    return {
      shown: "frustrated",
      holdUntil: now + FRUSTRATED_MS,
      missUnlockAt: now + MISS_COOLDOWN_MS,
      seenMisses: misses,
    };
  }

  if (holding) return { ...prev, seenMisses: misses };

  return {
    shown: band,
    holdUntil: prev.holdUntil,
    missUnlockAt: prev.missUnlockAt,
    seenMisses: misses,
  };
}

export function pickPlayMascot(random: () => number = Math.random): PlayMascotId {
  const index = Math.min(PLAY_MASCOTS.length - 1, Math.floor(random() * PLAY_MASCOTS.length));
  return PLAY_MASCOTS[index] ?? "liz";
}

const MASCOT_SET: ReadonlySet<string> = new Set(PLAY_MASCOTS);

export function isPlayMascotId(value: unknown): value is PlayMascotId {
  return typeof value === "string" && MASCOT_SET.has(value);
}

export function isMascotChoice(value: unknown): value is MascotChoice {
  return value === "random" || isPlayMascotId(value);
}

export function parseMascotChoice(value: unknown, fallback: MascotChoice = "random"): MascotChoice {
  return isMascotChoice(value) ? value : fallback;
}

export function resolveMascotForSession(choice: MascotChoice, random: () => number = Math.random): PlayMascotId {
  return choice === "random" ? pickPlayMascot(random) : choice;
}

const LEGACY_AVATAR_TO_MASCOT: Readonly<Record<string, MascotChoice>> = {
  "🦁": "lion",
  "🐱": "bunny",
  "🎸": "metalhead",
  "⭐": "liz",
  "🚀": "tomas",
  "🎵": "gwen",
  "🌈": "hedgehog",
};

/**
 * Migrates legacy emoji / SVG avatar strings from older saved profiles to a valid MascotChoice.
 */
export function migrateLegacyAvatarToMascot(legacyAvatar: unknown, kind: "kid" | "adult" = "kid"): MascotChoice {
  if (isMascotChoice(legacyAvatar)) return legacyAvatar;
  if (typeof legacyAvatar === "string") {
    const trimmed = legacyAvatar.trim();
    if (trimmed in LEGACY_AVATAR_TO_MASCOT) return LEGACY_AVATAR_TO_MASCOT[trimmed];
    if (trimmed === "🥁") return kind === "adult" ? "daddy" : "random";
  }
  return "random";
}
