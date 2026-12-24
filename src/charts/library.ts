import { foldTitle } from "../search/titleMatch";
import type { Song } from "../song/types";

export const EDITED_TAG = "[editado]";

export type LocalChart = {
  id: string;
  /** Folded artist and title of the song this edit belongs to. */
  identity: string;
  title: string;
  artist: string;
  label: string;
  song: Song;
  updatedAt: string;
};

export type LocalChartDraft = {
  identity: string;
  title: string;
  artist: string;
  label: string;
  song: Song;
};

export function songIdentity(artist: string, title: string): string {
  return `${foldTitle(artist).trim()}|${foldTitle(title).trim()}`;
}

export function editedLabel(chart: Pick<LocalChart, "label" | "title">): string {
  const name = chart.label.trim() || chart.title.trim() || "Versão";
  return `${EDITED_TAG} ${name}`;
}

export function addLocalChart(charts: readonly LocalChart[], draft: LocalChartDraft, updatedAt: string, id: string): LocalChart[] {
  const next: LocalChart = {
    id,
    identity: draft.identity,
    title: draft.title.trim() || "Sem título",
    artist: draft.artist.trim(),
    label: draft.label.trim() || draft.title.trim() || "Versão",
    song: draft.song,
    updatedAt,
  };
  return [next, ...charts.filter((chart) => chart.id !== id)];
}

export function renameLocalChart(charts: readonly LocalChart[], id: string, label: string): LocalChart[] {
  const name = label.trim();
  if (!name) return [...charts];
  return charts.map((chart) => (chart.id === id ? { ...chart, label: name } : chart));
}

export function removeLocalChart(charts: readonly LocalChart[], id: string): LocalChart[] {
  return charts.filter((chart) => chart.id !== id);
}

/** Local edits whose title, artist, or label matches the search the player just typed. */
export function matchingLocalCharts(query: string, charts: readonly LocalChart[]): LocalChart[] {
  const needle = foldTitle(query).trim();
  if (!needle) return [];
  return charts.filter((chart) => {
    const hay = foldTitle(`${chart.title} ${chart.artist} ${chart.label} ${chart.identity}`);
    return hay.includes(needle);
  });
}

export function chartsFromJson(raw: string | null): LocalChart[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isChart);
  } catch {
    return [];
  }
}

export function chartsToJson(charts: readonly LocalChart[]): string {
  return JSON.stringify(charts);
}

function isChart(value: unknown): value is LocalChart {
  if (!value || typeof value !== "object") return false;
  const chart = value as Partial<LocalChart>;
  return typeof chart.id === "string" && typeof chart.identity === "string" && typeof chart.title === "string" && !!chart.song;
}
