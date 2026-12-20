import { STARTER_CURRICULUM } from "../learn/content";
import { isoDay, practiceStreak, type PlayerProfile } from "../learn/progress";
import type { ThemeId } from "../theme/themes";

export type ProfileCardSummary = {
  theme: ThemeId;
  themeBadge: string;
  level: number;
  levelSubtitle: string;
  totalStars: number;
  completedLessons: number;
  streak: number;
  averageAccuracy: number | null;
  bestBpm: number | null;
  practicedCount: number;
};

export function resolveProfileTheme(player: PlayerProfile): ThemeId {
  if (player.kind === "adult") {
    return player.prefs.theme === "infantil" ? "claro" : player.prefs.theme;
  }
  return "infantil";
}

export function themeBadgeLabel(theme: ThemeId): string {
  if (theme === "infantil") return "Modo Infantil";
  if (theme === "claro") return "Estúdio Claro";
  return "Estúdio Escuro";
}

/**
 * Computes real persisted progress metrics for a profile card on the Start Screen.
 */
export function buildProfileCardSummary(player: PlayerProfile, now = new Date()): ProfileCardSummary {
  const theme = resolveProfileTheme(player);
  const lessonEntries = Object.values(player.lessons);
  const songEntries = Object.values(player.songs).flatMap((book) => Object.values(book));
  const allEntries = [...lessonEntries, ...songEntries];

  let totalStars = 0;
  let completedLessons = 0;
  let accuracySum = 0;
  let accuracyCount = 0;
  let bestBpm = 0;

  for (const item of lessonEntries) {
    totalStars += item.stars;
    if (item.stars > 0) completedLessons += 1;
  }
  for (const item of songEntries) {
    totalStars += item.stars;
  }
  for (const item of allEntries) {
    if (item.attempts > 0) {
      accuracySum += item.bestAccuracy;
      accuracyCount += 1;
    }
    if (item.bestBpm > bestBpm) bestBpm = item.bestBpm;
  }

  const totalCurriculumLessons = STARTER_CURRICULUM.units.reduce((sum, u) => sum + u.lessonIds.length, 0);
  const level = Math.max(1, 1 + Math.floor(completedLessons / 2) + Math.floor(totalStars / 12));
  const levelSubtitle =
    theme === "infantil"
      ? completedLessons > 0
        ? `${completedLessons}/${totalCurriculumLessons} aulas`
        : "Pronto para tocar"
      : completedLessons > 0
        ? `${completedLessons} ${completedLessons === 1 ? "lição concluída" : "lições concluídas"}`
        : "Novo baterista";

  const { streak } = practiceStreak(player.practiceDays, isoDay(now));

  return {
    theme,
    themeBadge: themeBadgeLabel(theme),
    level,
    levelSubtitle,
    totalStars,
    completedLessons,
    streak,
    averageAccuracy: accuracyCount > 0 ? Math.round(accuracySum / accuracyCount) : null,
    bestBpm: bestBpm > 0 ? bestBpm : null,
    practicedCount: accuracyCount,
  };
}
