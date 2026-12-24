/** Title search: a title prefix, or a whole word equal to the query. */

const WORD = /[\p{L}\p{N}]+/gu;

export function foldTitle(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/**
 * 0 when the title starts with the query, at any length.
 * 1 when some whole word equals the query (from 2 characters).
 * A word prefix such as "to" inside "Together" does not match.
 */
export function matchRank(query: string, title: string): 0 | 1 | null {
  const needle = foldTitle(query).trim();
  if (!needle) return null;
  const text = foldTitle(title).trim();
  if (text.startsWith(needle)) return 0;
  if ([...needle].length < 2) return null;
  const words = text.match(WORD) ?? [];
  return words.some((word) => word === needle) ? 1 : null;
}

export function rankTitles<T extends { title: string }>(query: string, items: readonly T[]): T[] {
  return items
    .map((item) => ({ item, rank: matchRank(query, item.title) }))
    .filter((row): row is { item: T; rank: 0 | 1 } => row.rank != null)
    .sort((a, b) => a.rank - b.rank || a.item.title.localeCompare(b.item.title, "pt-BR"))
    .map((row) => row.item);
}
