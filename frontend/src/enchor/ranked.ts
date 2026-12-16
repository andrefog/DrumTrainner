import { searchDrumCharts } from "./client";
import type { DrumChartHit, EnchorPage } from "./map";
import { rankBySearch, rankMatch, searchWords, type SearchFields } from "../search/rank";

const FALLBACK_UNDER = 10;
const MAX_WORD_QUERIES = 3;
const MIN_WORD_LENGTH = 3;

export function chartFields(hit: Pick<DrumChartHit, "title" | "artist">): SearchFields {
  return { title: hit.title, artist: hit.artist };
}

/** Up to three words long enough to search, and only when the query has two or more words. */
export function fallbackSearchWords(query: string): string[] {
  const words = searchWords(query);
  if (words.length < 2) return [];
  return words.filter((word) => word.length >= MIN_WORD_LENGTH).slice(0, MAX_WORD_QUERIES);
}

/**
 * Exact-query charts stay in front, in rank order.
 * Word-query charts follow, also ranked, without repeating an md5.
 * A word-query chart that shares no query word is dropped.
 */
export function mergeRankedHits(query: string, exact: readonly DrumChartHit[], extra: readonly DrumChartHit[]): DrumChartHit[] {
  const seen = new Set<string>();
  const exactUnique: DrumChartHit[] = [];
  for (const hit of exact) {
    if (seen.has(hit.md5)) continue;
    seen.add(hit.md5);
    exactUnique.push(hit);
  }
  const extraUnique: DrumChartHit[] = [];
  for (const hit of extra) {
    if (seen.has(hit.md5)) continue;
    seen.add(hit.md5);
    if (!rankMatch(query, chartFields(hit))) continue;
    extraUnique.push(hit);
  }
  const rankedExact = rankBySearch(query, exactUnique, chartFields);
  const rankedIds = new Set(rankedExact.map((hit) => hit.md5));
  const unmatchedExact = exactUnique.filter((hit) => !rankedIds.has(hit.md5));
  return [...rankedExact, ...unmatchedExact, ...rankBySearch(query, extraUnique, chartFields)];
}

export async function searchRankedDrumCharts(
  query: string,
  page: number,
  fetchImpl: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<EnchorPage> {
  const exact = await searchDrumCharts(query, page, fetchImpl, signal);
  const words = fallbackSearchWords(query);
  if (page !== 1 || exact.hits.length >= FALLBACK_UNDER || words.length === 0) {
    return { ...exact, hits: mergeRankedHits(query, exact.hits, []) };
  }
  const pages = await Promise.all(
    words.map(async (word) => {
      try {
        return await searchDrumCharts(word, 1, fetchImpl, signal);
      } catch (err) {
        if (signal?.aborted) throw err;
        return null;
      }
    }),
  );
  const extra = pages.flatMap((result) => result?.hits ?? []);
  const hits = mergeRankedHits(query, exact.hits, extra);
  return {
    ...exact,
    hits,
    total: Math.max(exact.total, hits.length),
  };
}
