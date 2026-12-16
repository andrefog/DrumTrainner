/** Shared ranking for the local library and Enchor. Lower tier is a better match. */

export type SearchFields = {
  title: string;
  artist?: string;
};

export type SearchRank = {
  tier: 1 | 2 | 3 | 4;
  /** How many query words show up in the artist and title. */
  words: number;
};

const MARKS = /\p{M}/gu;
const NOT_WORD = /[^\p{L}\p{N}]+/gu;

/** Case, accents, and punctuation do not affect a match. */
export function normalizeSearch(value: string): string {
  return value.normalize("NFD").replace(MARKS, "").toLowerCase().replace(NOT_WORD, " ").trim().replace(/\s+/g, " ");
}

export function searchWords(query: string): string[] {
  const text = normalizeSearch(query);
  return text ? text.split(" ") : [];
}

/**
 * 1 — title or artist starts with the whole query.
 * 2 — the whole query appears anywhere.
 * 3 — every word appears, in any order.
 * 4 — only some words appear (`words` says how many).
 */
export function rankMatch(query: string, fields: SearchFields): SearchRank | null {
  const needle = normalizeSearch(query);
  if (!needle) return null;
  const title = normalizeSearch(fields.title);
  const artist = normalizeSearch(fields.artist ?? "");
  const blob = `${artist} ${title}`.trim();
  const words = needle.split(" ");
  const matched = words.filter((word) => blob.includes(word)).length;
  if (title.startsWith(needle) || artist.startsWith(needle)) return { tier: 1, words: words.length };
  if (blob.includes(needle)) return { tier: 2, words: words.length };
  if (words.length > 1 && matched === words.length) return { tier: 3, words: matched };
  if (matched > 0) return { tier: 4, words: matched };
  return null;
}

/** Best tier first. Items with no matching word are dropped. */
export function rankBySearch<T>(query: string, items: readonly T[], fields: (item: T) => SearchFields): T[] {
  return items
    .map((item) => ({ item, rank: rankMatch(query, fields(item)) }))
    .filter((row): row is { item: T; rank: SearchRank } => row.rank != null)
    .sort((a, b) => {
      const left = fields(a.item);
      const right = fields(b.item);
      return a.rank.tier - b.rank.tier || b.rank.words - a.rank.words || left.title.localeCompare(right.title, "pt-BR");
    })
    .map((row) => row.item);
}
