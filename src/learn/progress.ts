import {
  appendRunHistory,
  computeTimingStats,
  evaluateLessonConsistency,
  sanitizeRecentRuns,
  unlockMinStarsForMode,
  type LessonConsistencyEvaluation,
  type LessonRunRecord,
} from "../engine/consistency";
import type { SessionSummary } from "../judge/scoring";
import {
  cloneBestRun,
  evaluateBestRun,
  sanitizeBestRunsMap,
  summaryToBestRun,
  type BestRun,
  type BestRunComparison,
} from "../judge/bestRun";
import { defaultPrefs, parsePrefs, sanitizeAvatar, type ProfileKind, type ProfilePrefs } from "../profiles/prefs";
import {
  defaultThemeForExperienceMode,
  migrateLegacyProfileTheme,
  resolveThemeId,
  type ExperienceMode,
  type ThemeId,
} from "../theme/themes";
import {
  isMascotChoice,
  migrateLegacyAvatarToMascot,
  parseMascotChoice,
  type MascotChoice,
} from "../ui/mascot/mood";
import { clampLessonBpm } from "./chart";
import { COPY } from "./copy";
import { STARTER_CURRICULUM } from "./content";
import { isLessonUnlocked, isPassed, lessonById, unitById, unitCards, unlockedUnitIds } from "./curriculum";
import { planRewards, type RewardBus, type RewardEvent } from "./rewards";
import { rateAttempt, STAR_RULES, type AttemptReview } from "./stars";
import { LEARN_STORAGE_KEY, type KeyValueStorage } from "./storage";
import type { Curriculum, Lesson, LessonCard, StarRating, UnitCard } from "./types";

export const MAX_PLAYER_NAME = 24;

export type LessonProgress = {
  stars: StarRating;
  /** True when the player cleared this lesson/drill at 100% accuracy (0 misses) in at least one session. Never downgraded. */
  platinum?: boolean;
  bestAccuracy: number;
  attempts: number;
  passes: number;
  /** Passing attempts played at the lesson's target BPM. */
  targetPasses: number;
  bestBpm: number;
  lastBpm: number;
  /** Rolling history of most recent sessions (max 10 in adult mode, max 5 in kids mode). */
  recentRuns?: LessonRunRecord[];
  /** Rolling average accuracy (0–100) computed from `recentRuns`. */
  consistencyAvgPercent?: number;
  /** Count of sessions stored in `recentRuns`. */
  completedRunsCount?: number;
  /** True once the player has proven consistency ("Afiado") at least once; preserved to detect review regressions. */
  everSharp?: boolean;
};

export type PlayerProfile = {
  id: string;
  name: string;
  avatar: string;
  /** Linked mascot character or "random" for per-session shuffle. */
  mascotId: MascotChoice;
  /** Pedagogical & gameplay ruleset (Hit Windows, adapted charts, gamification). */
  experienceMode: ExperienceMode;
  /** Visual appearance theme from `THEME_REGISTRY` (completely decoupled from `experienceMode`). */
  themeId: ThemeId;
  kind: ProfileKind;
  createdAt: string;
  prefs: ProfilePrefs;
  lessons: Record<string, LessonProgress>;
  /** Stars per chart identity, then per section id. */
  songs: Record<string, Record<string, LessonProgress>>;
  /** Best full-song run snapshots keyed by `bestRunKey({ songId, experienceMode, judgeDifficulty })`. */
  bestRuns: Record<string, BestRun>;
  practiceDays: string[];
  stickers: string[];
  /** Unlocked exclusively by achieving a 100% Perfect clear on the Final Boss. */
  extraStageUnlocked: boolean;
};

export type ProfileDraft = {
  avatar?: string;
  mascotId?: MascotChoice;
  experienceMode?: ExperienceMode;
  themeId?: ThemeId;
  kind?: ProfileKind;
  theme?: ThemeId | string;
  leftHanded?: boolean;
};

export type PlayerError = "empty-name" | "long-name" | "missing-player";

export type PlayerResult = { ok: true; player: PlayerProfile } | { ok: false; error: PlayerError };

export type RecordResult =
  | {
      ok: true;
      progress: LessonProgress;
      review: AttemptReview;
      events: RewardEvent[];
      previousConsistency: LessonConsistencyEvaluation;
      consistency: LessonConsistencyEvaluation;
    }
  | { ok: false; error: "no-player" | "unknown-lesson" };

export type ProgressSave = {
  version: 1;
  activePlayerId: string | null;
  players: PlayerProfile[];
};

type Save = ProgressSave;

export function isoDay(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function practiceStreak(days: readonly string[], today: string): { streak: number; practicedToday: boolean; totalDays: number } {
  const unique = [...new Set(days.filter(isDay))].sort();
  const practicedToday = unique.includes(today);
  const anchor = practicedToday ? today : previousDay(today);
  const known = new Set(unique);
  let streak = 0;
  let cursor = anchor;
  while (known.has(cursor)) {
    streak += 1;
    cursor = previousDay(cursor);
  }
  return { streak, practicedToday, totalDays: unique.length };
}

export function normalizePlayerName(raw: string): { ok: true; name: string } | { ok: false; error: "empty-name" | "long-name" } {
  const name = raw.trim().replace(/\s+/g, " ");
  if (!name) return { ok: false, error: "empty-name" };
  if ([...name].length > MAX_PLAYER_NAME) return { ok: false, error: "long-name" };
  return { ok: true, name };
}

export function isMastered(
  lessonId: string,
  catalog: Curriculum,
  progress: LessonProgress | null,
  experienceMode: ExperienceMode = "adult",
): boolean {
  const lesson = lessonById(catalog, lessonId);
  if (!lesson || !progress) return false;
  const recentRuns = progress.recentRuns ?? [];
  if (recentRuns.length === 0) return false;
  return (
    isPassed(lesson, progress.stars, experienceMode) &&
    evaluateLessonConsistency(recentRuns, experienceMode, Boolean(progress.everSharp)).isSharp
  );
}

export class ProgressStore {
  private state: Save;

  constructor(
    private readonly options: {
      storage: KeyValueStorage;
      catalog?: Curriculum;
      rewards?: RewardBus;
      now?: () => Date;
      id?: () => string;
    },
  ) {
    this.state = readSave(options.storage);
  }

  get catalog(): Curriculum {
    return this.options.catalog ?? STARTER_CURRICULUM;
  }

  players(): PlayerProfile[] {
    return this.state.players.map(clonePlayer);
  }

  active(): PlayerProfile | null {
    const player = this.state.players.find((item) => item.id === this.state.activePlayerId);
    return player ? clonePlayer(player) : null;
  }

  create(rawName: string, draft: ProfileDraft = {}): PlayerResult {
    const named = normalizePlayerName(rawName);
    if (!named.ok) return named;
    const migrated = migrateLegacyProfileTheme({
      experienceMode: draft.experienceMode,
      kind: draft.kind,
      themeId: draft.themeId,
      legacyTheme: draft.theme,
    });
    const experienceMode = migrated.experienceMode;
    const kind: ProfileKind = experienceMode === "adult" ? "adult" : "kid";
    const themeId =
      draft.themeId !== undefined || draft.theme !== undefined
        ? migrated.themeId
        : defaultThemeForExperienceMode(experienceMode);
    const basePrefs = defaultPrefs(kind);
    const prefs = parsePrefs(
      {
        ...basePrefs,
        theme: themeId,
        ...(draft.leftHanded !== undefined ? { leftHanded: draft.leftHanded } : {}),
      },
      kind,
    );
    const mascotId: MascotChoice =
      draft.mascotId !== undefined
        ? parseMascotChoice(draft.mascotId, "random")
        : draft.avatar !== undefined
          ? migrateLegacyAvatarToMascot(draft.avatar, kind)
          : kind === "adult"
            ? "daddy"
            : "liz";
    const player: PlayerProfile = {
      id: this.options.id?.() ?? defaultId(),
      name: named.name,
      avatar: sanitizeAvatar(draft.avatar),
      mascotId,
      experienceMode,
      themeId,
      kind,
      createdAt: this.now().toISOString(),
      prefs,
      lessons: {},
      songs: {},
      bestRuns: {},
      practiceDays: [],
      stickers: [],
      extraStageUnlocked: false,
    };
    this.state = { ...this.state, activePlayerId: player.id, players: [...this.state.players, player] };
    this.persist();
    return { ok: true, player: clonePlayer(player) };
  }

  exportState(): ProgressSave {
    return {
      version: 1,
      activePlayerId: this.state.activePlayerId,
      players: this.state.players.map(clonePlayer),
    };
  }

  replaceState(next: unknown): ProgressSave {
    this.state = sanitizeProgressSave(next);
    this.persist();
    return this.exportState();
  }

  rename(id: string, rawName: string): PlayerResult {
    const named = normalizePlayerName(rawName);
    if (!named.ok) return named;
    const player = this.state.players.find((item) => item.id === id);
    if (!player) return { ok: false, error: "missing-player" };
    player.name = named.name;
    this.persist();
    return { ok: true, player: clonePlayer(player) };
  }

  delete(id: string): boolean {
    const next = this.state.players.filter((item) => item.id !== id);
    if (next.length === this.state.players.length) return false;
    const activePlayerId = this.state.activePlayerId === id ? next[0]?.id ?? null : this.state.activePlayerId;
    this.state = { ...this.state, players: next, activePlayerId };
    this.persist();
    return true;
  }

  select(id: string): boolean {
    if (!this.state.players.some((item) => item.id === id)) return false;
    this.state = { ...this.state, activePlayerId: id };
    this.persist();
    return true;
  }

  patchPrefs(id: string, patch: Partial<ProfilePrefs>): boolean {
    const player = this.state.players.find((item) => item.id === id);
    if (!player) return false;
    player.prefs = parsePrefs({ ...player.prefs, ...patch }, player.kind);
    if (patch.theme !== undefined) {
      player.themeId = player.prefs.theme;
    }
    this.persist();
    return true;
  }

  /** Permanently unlocks the secret Extra Stage for this profile. Returns true if newly unlocked. */
  unlockExtraStage(id: string): boolean {
    const player = this.state.players.find((item) => item.id === id);
    if (!player || player.extraStageUnlocked) return false;
    player.extraStageUnlocked = true;
    this.persist();
    return true;
  }

  /** Read the saved best full-song run for a profile and scoped song/mode/difficulty key. */
  getBestRun(playerId: string, key: string): BestRun | null {
    const player = this.state.players.find((item) => item.id === playerId);
    const saved = player?.bestRuns[key];
    return saved ? cloneBestRun(saved) : null;
  }

  /**
   * Evaluate a finished song run against the previously saved best run (reading `previousBest`
   * strictly BEFORE persisting) and update `player.bestRuns[key]` only when eligible and improved.
   */
  recordBestRun(
    playerId: string,
    key: string,
    summary: SessionSummary,
    options?: { eligibleForRecord?: boolean },
  ): BestRunComparison {
    const current = summaryToBestRun(summary, this.now().getTime());
    const player = this.state.players.find((item) => item.id === playerId);
    const previousBest = player?.bestRuns[key] ? cloneBestRun(player.bestRuns[key]) : null;
    const eligible = options?.eligibleForRecord ?? true;
    const comparison = evaluateBestRun(current, previousBest, eligible);
    if (player && comparison.didSave && comparison.savedBest) {
      player.bestRuns = {
        ...player.bestRuns,
        [key]: cloneBestRun(comparison.savedBest),
      };
      this.persist();
    }
    return comparison;
  }

  patchAppearance(
    id: string,
    patch: {
      name?: string;
      avatar?: string;
      mascotId?: MascotChoice;
      experienceMode?: ExperienceMode;
      themeId?: ThemeId;
      kind?: ProfileKind;
      theme?: ThemeId | string;
      leftHanded?: boolean;
    },
  ): PlayerResult {
    const player = this.state.players.find((item) => item.id === id);
    if (!player) return { ok: false, error: "missing-player" };
    if (patch.name !== undefined) {
      const named = normalizePlayerName(patch.name);
      if (!named.ok) return named;
      player.name = named.name;
    }
    if (patch.avatar !== undefined) player.avatar = sanitizeAvatar(patch.avatar);
    if (patch.mascotId !== undefined) player.mascotId = parseMascotChoice(patch.mascotId, player.mascotId);

    const nextMode: ExperienceMode | undefined =
      patch.experienceMode ?? (patch.kind ? (patch.kind === "adult" ? "adult" : "kids") : undefined);
    const nextKind: ProfileKind | undefined = nextMode ? (nextMode === "adult" ? "adult" : "kid") : undefined;

    if (nextMode && nextKind && nextKind !== player.kind) {
      const fresh = defaultPrefs(nextKind);
      player.experienceMode = nextMode;
      player.kind = nextKind;
      player.prefs = {
        ...player.prefs,
        pro: fresh.pro,
        judgeDifficulty: fresh.judgeDifficulty,
      };
    }

    const requestedTheme = patch.themeId ?? patch.theme;
    if (requestedTheme !== undefined) {
      const resolved = resolveThemeId(requestedTheme, player.themeId);
      player.themeId = resolved;
      player.prefs = { ...player.prefs, theme: resolved };
    }
    if (patch.leftHanded !== undefined) {
      player.prefs = { ...player.prefs, leftHanded: patch.leftHanded };
    }
    player.prefs = parsePrefs(player.prefs, player.kind);
    player.themeId = player.prefs.theme;
    this.persist();
    return { ok: true, player: clonePlayer(player) };
  }

  record(lessonId: string, summary: SessionSummary, bpm: number): RecordResult {
    const player = this.state.players.find((item) => item.id === this.state.activePlayerId);
    if (!player) return { ok: false, error: "no-player" };
    const lesson = lessonById(this.catalog, lessonId);
    if (!lesson) return { ok: false, error: "unknown-lesson" };
    const mode = player.experienceMode;
    const unlockStars = unlockMinStarsForMode(mode);
    const effectiveGoal = {
      ...lesson.goal,
      minStars: unlockStars,
      minAccuracy: STAR_RULES[unlockStars],
    };
    const review = rateAttempt(summary, effectiveGoal);
    const tempo = clampLessonBpm(lesson, bpm);
    const previous = player.lessons[lessonId] ?? emptyProgress();
    const stars = Math.max(previous.stars, review.stars) as StarRating;
    const platinum = Boolean(previous.platinum || review.platinum);
    const passed = review.passed;
    const previousRuns = previous.recentRuns ?? [];
    const previousConsistency = evaluateLessonConsistency(
      previousRuns,
      mode,
      Boolean(previous.everSharp),
    );
    const runRecord: LessonRunRecord = {
      timestamp: this.now().getTime(),
      accuracyPercent: review.accuracy,
      jitterMs: resolveSummaryJitterMs(summary),
      bpm: tempo,
      stars: review.stars,
      mode,
    };
    const recentRuns = appendRunHistory(previousRuns, runRecord, mode);
    const consistency = evaluateLessonConsistency(recentRuns, mode, Boolean(previous.everSharp));
    const everSharp = Boolean(previous.everSharp || consistency.isSharp);
    const progress: LessonProgress = {
      stars,
      platinum,
      bestAccuracy: Math.max(previous.bestAccuracy, review.accuracy),
      attempts: previous.attempts + 1,
      passes: previous.passes + (passed ? 1 : 0),
      targetPasses: previous.targetPasses + (passed && tempo >= lesson.bpmTarget ? 1 : 0),
      bestBpm: passed ? Math.max(previous.bestBpm, tempo) : previous.bestBpm,
      lastBpm: tempo,
      recentRuns,
      consistencyAvgPercent: consistency.consistencyAvgPercent,
      completedRunsCount: consistency.completedRunsCount,
      everSharp,
    };
    const today = isoDay(this.now());
    const previousStreak = practiceStreak(player.practiceDays, today).streak;
    const practiceDays = addDay(player.practiceDays, today);
    const streak = practiceStreak(practiceDays, today).streak;
    const starsBefore = starMap(player);
    const starsAfter = { ...starsBefore, [lessonId]: stars };
    const planned = planRewards({
      lesson,
      minStars: unlockStars,
      previousStars: previous.stars,
      nextStars: stars,
      unlockedUnitsBefore: unitsFrom(this.catalog, unlockedUnitIds(this.catalog, starsBefore, mode)),
      unlockedUnitsAfter: unitsFrom(this.catalog, unlockedUnitIds(this.catalog, starsAfter, mode)),
      previousStreak,
      streak,
      ownedStickers: player.stickers,
    });
    player.lessons[lessonId] = progress;
    player.practiceDays = practiceDays;
    player.stickers = planned.stickers;
    this.persist();
    for (const reward of planned.events) this.options.rewards?.emit(reward);
    return {
      ok: true,
      progress: cloneProgress(progress),
      review,
      events: planned.events,
      previousConsistency,
      consistency,
    };
  }

  recordSong(
    songKey: string,
    stepId: string,
    lesson: Pick<Lesson, "goal" | "bpmMin" | "bpmTarget">,
    summary: SessionSummary,
    bpm: number,
  ): RecordResult {
    const player = this.state.players.find((item) => item.id === this.state.activePlayerId);
    if (!player) return { ok: false, error: "no-player" };
    const mode = player.experienceMode;
    const review = rateAttempt(summary, lesson.goal);
    const tempo = clampLessonBpm(lesson, bpm);
    const book = player.songs[songKey] ?? {};
    const previous = book[stepId] ?? emptyProgress();
    const stars = Math.max(previous.stars, review.stars) as StarRating;
    const platinum = Boolean(previous.platinum || review.platinum);
    const passed = review.passed;
    const previousRuns = previous.recentRuns ?? [];
    const previousConsistency = evaluateLessonConsistency(
      previousRuns,
      mode,
      Boolean(previous.everSharp),
    );
    const runRecord: LessonRunRecord = {
      timestamp: this.now().getTime(),
      accuracyPercent: review.accuracy,
      jitterMs: resolveSummaryJitterMs(summary),
      bpm: tempo,
      stars: review.stars,
      mode,
    };
    const recentRuns = appendRunHistory(previousRuns, runRecord, mode);
    const consistency = evaluateLessonConsistency(recentRuns, mode, Boolean(previous.everSharp));
    const everSharp = Boolean(previous.everSharp || consistency.isSharp);
    const progress: LessonProgress = {
      stars,
      platinum,
      bestAccuracy: Math.max(previous.bestAccuracy, review.accuracy),
      attempts: previous.attempts + 1,
      passes: previous.passes + (passed ? 1 : 0),
      targetPasses: previous.targetPasses + (passed && tempo >= lesson.bpmTarget ? 1 : 0),
      bestBpm: passed ? Math.max(previous.bestBpm, tempo) : previous.bestBpm,
      lastBpm: tempo,
      recentRuns,
      consistencyAvgPercent: consistency.consistencyAvgPercent,
      completedRunsCount: consistency.completedRunsCount,
      everSharp,
    };
    player.songs = { ...player.songs, [songKey]: { ...book, [stepId]: progress } };
    player.practiceDays = addDay(player.practiceDays, isoDay(this.now()));
    this.persist();
    return {
      ok: true,
      progress: cloneProgress(progress),
      review,
      events: [],
      previousConsistency,
      consistency,
    };
  }

  songStars(songKey: string): Record<string, StarRating> {
    const book = this.active()?.songs[songKey] ?? {};
    const stars: Record<string, StarRating> = {};
    for (const [id, progress] of Object.entries(book)) stars[id] = progress.stars;
    return stars;
  }

  starsOf(lessonId: string): StarRating {
    return this.active()?.lessons[lessonId]?.stars ?? 0;
  }

  unlocked(lessonId: string): boolean {
    const active = this.active();
    return isLessonUnlocked(this.catalog, lessonId, starMap(active), active?.experienceMode);
  }

  cards(): UnitCard[] {
    const active = this.active();
    return unitCards(this.catalog, starMap(active), active?.experienceMode);
  }

  lessonCards(): LessonCard[] {
    return this.cards().flatMap((card) => card.lessons);
  }

  streak(): { streak: number; practicedToday: boolean; totalDays: number } {
    return practiceStreak(this.active()?.practiceDays ?? [], isoDay(this.now()));
  }

  stickers(): string[] {
    return [...(this.active()?.stickers ?? [])];
  }

  mastered(lessonId: string): boolean {
    const active = this.active();
    const progress = active?.lessons[lessonId] ?? null;
    return isMastered(lessonId, this.catalog, progress, active?.experienceMode ?? "adult");
  }

  private now(): Date {
    return this.options.now?.() ?? new Date();
  }

  private persist() {
    this.options.storage.set(LEARN_STORAGE_KEY, JSON.stringify(this.state));
  }
}

export function seedStarterPlayers(store: ProgressStore, names: readonly string[] = COPY.players.starter): PlayerProfile[] {
  if (store.players().length) return store.players();
  const created: PlayerProfile[] = [];
  for (const name of names) {
    const result = store.create(name);
    if (result.ok) created.push(result.player);
  }
  if (created[0]) store.select(created[0].id);
  return created;
}

function unitsFrom(catalog: Curriculum, ids: readonly string[]) {
  return ids.map((id) => unitById(catalog, id)).filter((unit): unit is NonNullable<typeof unit> => unit != null);
}

function starMap(player: PlayerProfile | null): Record<string, number> {
  if (!player) return {};
  const stars: Record<string, number> = {};
  for (const [id, progress] of Object.entries(player.lessons)) stars[id] = progress.stars;
  return stars;
}

function emptyProgress(): LessonProgress {
  return {
    stars: 0,
    platinum: false,
    bestAccuracy: 0,
    attempts: 0,
    passes: 0,
    targetPasses: 0,
    bestBpm: 0,
    lastBpm: 0,
    recentRuns: [],
    consistencyAvgPercent: 0,
    completedRunsCount: 0,
    everSharp: false,
  };
}

function resolveSummaryJitterMs(summary: SessionSummary): number {
  if (typeof summary.jitterMs === "number" && Number.isFinite(summary.jitterMs) && summary.jitterMs >= 0) {
    return Math.min(500, Math.round(summary.jitterMs * 10) / 10);
  }
  if (summary.hitDeltasMs && summary.hitDeltasMs.length > 0) {
    return computeTimingStats(summary.hitDeltasMs).jitterMs;
  }
  return 0;
}

function cloneProgress(progress: LessonProgress): LessonProgress {
  return {
    ...progress,
    recentRuns: (progress.recentRuns ?? []).map((run) => ({ ...run })),
  };
}

function addDay(days: readonly string[], day: string): string[] {
  if (days.includes(day)) return [...days];
  return [...days, day].sort();
}

function previousDay(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(year, (month ?? 1) - 1, day ?? 1);
  date.setDate(date.getDate() - 1);
  return isoDay(date);
}

function isDay(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function defaultId(): string {
  const crypto = globalThis.crypto;
  if (crypto?.randomUUID) return crypto.randomUUID();
  return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function clonePlayer(player: PlayerProfile): PlayerProfile {
  return {
    ...player,
    prefs: { ...player.prefs },
    lessons: Object.fromEntries(Object.entries(player.lessons).map(([id, progress]) => [id, cloneProgress(progress)])),
    songs: Object.fromEntries(
      Object.entries(player.songs).map(([songKey, book]) => [
        songKey,
        Object.fromEntries(Object.entries(book).map(([id, progress]) => [id, cloneProgress(progress)])),
      ]),
    ),
    bestRuns: Object.fromEntries(
      Object.entries(player.bestRuns ?? {}).map(([key, run]) => [key, cloneBestRun(run)]),
    ),
    practiceDays: [...player.practiceDays],
    stickers: [...player.stickers],
  };
}

function readSave(storage: KeyValueStorage): Save {
  const raw = storage.get(LEARN_STORAGE_KEY);
  if (!raw) return emptySave();
  try {
    return sanitize(JSON.parse(raw));
  } catch {
    return emptySave();
  }
}

function emptySave(): Save {
  return { version: 1, activePlayerId: null, players: [] };
}

export function sanitizeProgressSave(value: unknown): ProgressSave {
  return sanitize(value);
}

function sanitize(value: unknown): Save {
  if (!isRecord(value) || value.version !== 1 || !Array.isArray(value.players)) return emptySave();
  const players: PlayerProfile[] = [];
  const seen = new Set<string>();
  for (const item of value.players) {
    const player = sanitizePlayer(item);
    if (!player || seen.has(player.id)) continue;
    seen.add(player.id);
    players.push(player);
  }
  const requested = typeof value.activePlayerId === "string" ? value.activePlayerId : null;
  const activePlayerId = players.some((player) => player.id === requested) ? requested : players[0]?.id ?? null;
  return { version: 1, activePlayerId, players };
}

function sanitizePlayer(value: unknown): PlayerProfile | null {
  if (!isRecord(value) || typeof value.id !== "string" || !value.id || typeof value.name !== "string" || !value.name.trim()) {
    return null;
  }
  const rawPrefsTheme = isRecord(value.prefs) ? value.prefs.theme : undefined;
  const migrated = migrateLegacyProfileTheme({
    experienceMode: value.experienceMode,
    kind: value.kind,
    themeId: value.themeId,
    legacyTheme: rawPrefsTheme,
  });
  const lessons: Record<string, LessonProgress> = {};
  if (isRecord(value.lessons)) {
    for (const [id, progress] of Object.entries(value.lessons)) {
      const clean = sanitizeProgress(progress, migrated.experienceMode);
      if (id && clean) lessons[id] = clean;
    }
  }
  const kind: ProfileKind = migrated.experienceMode === "adult" ? "adult" : "kid";
  const avatar = sanitizeAvatar(value.avatar);
  const mascotId: MascotChoice = isMascotChoice(value.mascotId)
    ? value.mascotId
    : migrateLegacyAvatarToMascot(value.avatar, kind);
  const prefs = parsePrefs(
    isRecord(value.prefs) ? { ...value.prefs, theme: migrated.themeId } : { theme: migrated.themeId },
    kind,
  );
  return {
    id: value.id,
    name: value.name.trim(),
    avatar,
    mascotId,
    experienceMode: migrated.experienceMode,
    themeId: migrated.themeId,
    kind,
    createdAt: typeof value.createdAt === "string" ? value.createdAt : "",
    prefs,
    lessons,
    songs: sanitizeSongs(value.songs, migrated.experienceMode),
    bestRuns: sanitizeBestRunsMap(value.bestRuns),
    practiceDays: Array.isArray(value.practiceDays) ? value.practiceDays.filter((day): day is string => typeof day === "string" && isDay(day)) : [],
    stickers: Array.isArray(value.stickers) ? [...new Set(value.stickers.filter((id): id is string => typeof id === "string" && id.length > 0))] : [],
    extraStageUnlocked: value.extraStageUnlocked === true,
  };
}

function sanitizeSongs(value: unknown, mode: ExperienceMode): Record<string, Record<string, LessonProgress>> {
  if (!isRecord(value)) return {};
  const songs: Record<string, Record<string, LessonProgress>> = {};
  for (const [songKey, book] of Object.entries(value)) {
    if (!songKey || !isRecord(book)) continue;
    const steps: Record<string, LessonProgress> = {};
    for (const [id, progress] of Object.entries(book)) {
      const clean = sanitizeProgress(progress, mode);
      if (id && clean) steps[id] = clean;
    }
    if (Object.keys(steps).length) songs[songKey] = steps;
  }
  return songs;
}

function sanitizeProgress(value: unknown, mode: ExperienceMode): LessonProgress | null {
  if (!isRecord(value)) return null;
  const stars = clampStar(value.stars);
  const bestAccuracy = clampNumber(value.bestAccuracy, 0, 100);
  const platinum = value.platinum === true || (stars === 3 && bestAccuracy >= 100);
  const recentRuns = sanitizeRecentRuns(value.recentRuns, mode);
  const evaluation = evaluateLessonConsistency(recentRuns, mode, value.everSharp === true);
  return {
    stars,
    platinum,
    bestAccuracy,
    attempts: clampNumber(value.attempts, 0, 100_000),
    passes: clampNumber(value.passes, 0, 100_000),
    targetPasses: clampNumber(value.targetPasses, 0, 100_000),
    bestBpm: clampNumber(value.bestBpm, 0, 400),
    lastBpm: clampNumber(value.lastBpm, 0, 400),
    recentRuns,
    consistencyAvgPercent: evaluation.consistencyAvgPercent,
    completedRunsCount: evaluation.completedRunsCount,
    everSharp: value.everSharp === true || evaluation.isSharp,
  };
}

function clampStar(value: unknown): StarRating {
  const stars = typeof value === "number" ? value : 0;
  if (stars >= 3) return 3;
  if (stars >= 2) return 2;
  if (stars >= 1) return 1;
  return 0;
}

function clampNumber(value: unknown, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
