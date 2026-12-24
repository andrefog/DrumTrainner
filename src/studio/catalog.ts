import { PRESETS } from "../score/presets";
import {
  EXTRA_STAGE_ADULT_SONG,
  EXTRA_STAGE_ID,
  EXTRA_STAGE_KIDS_SONG,
  EXTRA_STAGE_TITLE,
  FINAL_BOSS_ADULT_SONG,
  FINAL_BOSS_ID,
  FINAL_BOSS_KIDS_SONG,
  FINAL_BOSS_TITLE,
} from "../score/finalBoss";
import type { ExperienceMode } from "../theme/types";
import { scoreToChart, songToChart } from "./chartConvert";
import { chartBarCount, type CustomSongRecord, type LibraryFilter, type LibrarySong, type StudioProfile } from "./types";
import { canViewSong } from "./permissions";

export const OFFICIAL_AUTHOR = "DrumTrainner";

function officialSong(
  id: string,
  title: string,
  artist: string,
  chart: LibrarySong["chart"],
): LibrarySong {
  return {
    id,
    official: true,
    ownerProfileId: null,
    visibility: "public",
    title,
    artist,
    bpm: chart.bpm,
    barCount: chartBarCount(chart),
    ownerName: OFFICIAL_AUTHOR,
    chart,
  };
}

export function officialLibrarySongs(
  experienceMode: ExperienceMode = "adult",
  extraStageUnlocked = false,
): LibrarySong[] {
  const presets = Object.entries(PRESETS).map(([id, score]) =>
    officialSong(`preset:${id}`, score.title, "", scoreToChart(score)),
  );
  const bossSong = experienceMode === "kids" ? FINAL_BOSS_KIDS_SONG : FINAL_BOSS_ADULT_SONG;
  const list: LibrarySong[] = [
    ...presets,
    officialSong(FINAL_BOSS_ID, FINAL_BOSS_TITLE, "Final Boss", songToChart(bossSong)),
  ];
  if (extraStageUnlocked) {
    const extraSong = experienceMode === "kids" ? EXTRA_STAGE_KIDS_SONG : EXTRA_STAGE_ADULT_SONG;
    list.push(officialSong(EXTRA_STAGE_ID, EXTRA_STAGE_TITLE, "Extra Stage", songToChart(extraSong)));
  }
  return list;
}

function officialTitleLookup(experienceMode: ExperienceMode): Map<string, string> {
  const map = new Map<string, string>();
  for (const [id, score] of Object.entries(PRESETS)) {
    map.set(`preset:${id}`, score.title);
  }
  map.set(FINAL_BOSS_ID, FINAL_BOSS_TITLE);
  map.set(EXTRA_STAGE_ID, EXTRA_STAGE_TITLE);
  void experienceMode;
  return map;
}

export function recordToLibrarySong(record: CustomSongRecord, sourceTitle?: string): LibrarySong {
  return {
    id: record.id,
    official: false,
    ownerProfileId: record.ownerProfileId,
    visibility: record.visibility,
    title: record.chart.title,
    artist: record.chart.artist,
    bpm: record.chart.bpm,
    barCount: chartBarCount(record.chart),
    ownerName: record.ownerNameSnapshot,
    origin: record.origin,
    sourceSongId: record.sourceSongId,
    sourceOwnerNameSnapshot: record.sourceOwnerNameSnapshot,
    sourceTitle,
    chart: record.chart,
    record,
  };
}

export function matchesLibraryFilter(song: LibrarySong, profile: StudioProfile, filter: LibraryFilter): boolean {
  if (!canViewSong(profile, song)) return false;
  if (song.official) return false;
  if (filter === "all") return true;
  if (filter === "mine") {
    return song.ownerProfileId === profile.id && song.origin !== "adjusted";
  }
  if (filter === "adjusted") {
    return song.ownerProfileId === profile.id && song.origin === "adjusted";
  }
  return song.visibility === "public" && song.ownerProfileId !== profile.id;
}

export function buildLibrarySongs(
  records: readonly CustomSongRecord[],
  profile: StudioProfile,
  experienceMode: ExperienceMode,
  includeOfficial = false,
  extraStageUnlocked = false,
): LibrarySong[] {
  const titles = officialTitleLookup(experienceMode);
  for (const record of records) titles.set(record.id, record.chart.title);
  const custom = records
    .map((record) => recordToLibrarySong(record, record.sourceSongId ? titles.get(record.sourceSongId) : undefined))
    .filter((song) => canViewSong(profile, song));
  if (!includeOfficial) return custom;
  return [...custom, ...officialLibrarySongs(experienceMode, extraStageUnlocked)];
}

export function officialSongById(
  id: string,
  experienceMode: ExperienceMode = "adult",
  extraStageUnlocked = false,
): LibrarySong | undefined {
  return officialLibrarySongs(experienceMode, extraStageUnlocked).find((song) => song.id === id);
}
