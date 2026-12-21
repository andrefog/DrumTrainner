/**
 * Modo Aprender domain API. Start from `createLearnKit`.
 * Strings live in `COPY`. Charts are songs the trainer already knows how to play.
 */

export { COPY, STICKERS, stickerById } from "./copy";
export type { StickerDef } from "./copy";
export { STARTER_CURRICULUM } from "./content";
export {
  curriculumIssues,
  isLessonUnlocked,
  isPassed,
  isUnitComplete,
  isUnitUnlocked,
  lessonById,
  loadCurriculum,
  unitById,
  unitCards,
  unlockedUnitIds,
} from "./curriculum";
export type { Curriculum, GoalCriteria, Lesson, LessonCard, LessonChart, PatternCell, PatternLayer, StarRating, Unit, UnitCard } from "./types";
export { clampLessonBpm, lessonMeter, lessonScore, lessonSong, meterLabel, piecesInSong, songFromPatterns } from "./chart";
export { chartFromExercises } from "./fromExercise";
export {
  accuracyOf,
  isPlatinumAccuracy,
  judgmentLabel,
  PLATINUM_ACCURACY,
  rateAttempt,
  STAR_RULES,
  starsFor,
} from "./stars";
export type { AttemptReview } from "./stars";
export { applyTempo, DEFAULT_MISSES_TO_LOWER, DEFAULT_SUCCESSES_TO_RAISE, startTempo } from "./tempo";
export type { TempoDecision, TempoMove, TempoOptions, TempoState } from "./tempo";
export { CallResponse, callPrompt, callStep, idleCall } from "./callResponse";
export type { CallEvent, CallPhase, CallSnapshot, CallState } from "./callResponse";
export { phraseBeats, phraseDurationMs, phrasePlaybackFromEngine } from "./playback";
export type { LearnEngine, PhrasePlayback } from "./playback";
export {
  clampSessionMinutes,
  formatMinutes,
  projectSession,
  SESSION_DEFAULT_MINUTES,
  SESSION_MAX_MINUTES,
  SESSION_MIN_MINUTES,
  SESSION_WRAP_UP_SEC,
  SessionTimer,
  sessionLimitSec,
} from "./session";
export type { SessionPhase, SessionSnapshot } from "./session";
export { planRewards, RewardBus } from "./rewards";
export type { RewardEvent, RewardKind, RewardListener } from "./rewards";
export {
  isMastered,
  isoDay,
  MAX_PLAYER_NAME,
  normalizePlayerName,
  practiceStreak,
  ProgressStore,
  seedStarterPlayers,
} from "./progress";
export type { LessonProgress, PlayerError, PlayerProfile, PlayerResult, RecordResult } from "./progress";
export { LEARN_STORAGE_KEY, learnLocalStorage, MemoryStorage } from "./storage";
export type { KeyValueStorage } from "./storage";
export { progressProfile } from "./profile";
export type { ActiveProfileProvider } from "./profile";
export { createLearnKit } from "./kit";
export type { LearnKit } from "./kit";
export { mountLearnDebug } from "./debug";
export { useLearnKit } from "./useLearnKit";
export type { SessionSummary } from "../judge/scoring";
