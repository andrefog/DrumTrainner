/** Title search: prefix first, then a word boundary. Never a match inside a word. */

const WORD = /[\p{L}\p{N}]+/gu;

export function foldTitle(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/**
 * 0 when the title itself starts with the query.
 * 1 when a later word starts with it (from 2 characters, so "TO" hits "Kisses To You").
 * A single letter only matches the start of the title.
 */
export function matchRank(query: string, title: string): 0 | 1 | null {
  const needle = foldTitle(query).trim();
  if (!needle) return null;
  const text = foldTitle(title).trim();
  if (text.startsWith(needle)) return 0;
  if ([...needle].length < 2) return null;
  const words = text.match(WORD) ?? [];
  for (let index = 0; index < words.length; index += 1) {
    if (!words[index].startsWith(needle)) continue;
    return index === 0 ? 0 : 1;
  }
  return null;
}

export function rankTitles<T extends { title: string }>(query: string, items: readonly T[]): T[] {
  return items
    .map((item) => ({ item, rank: matchRank(query, item.title) }))
    .filter((row): row is { item: T; rank: 0 | 1 } => row.rank != null)
    .sort((a, b) => a.rank - b.rank || a.item.title.localeCompare(b.item.title, "pt-BR"))
    .map((row) => row.item);
}
