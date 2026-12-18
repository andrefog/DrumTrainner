import type { ListenMode, MixRow } from "../audio/mixRows";
import type { TrackMix } from "../audio/trackMix";
import type { DrumChartHit } from "../enchor/map";

export const MAX_HISTORY_SONGS = 10;

export type SongSourceKind = "enchor" | "file" | "local" | "preset";

export type SongPlaybackPrefs = {
  /** Playback rate multiplier (e.g. 0.75 = 75%) for songs with decoded audio. */
  speed?: number;
  /** Custom BPM for presets or charts without decoded audio. */
  bpm?: number;
  /** Mixer listen mode ("song" | "stems" | "none"). */
  listenMode?: ListenMode;
  /** Per-track mute map and active solo track id. */
  trackMix?: TrackMix;
};

export type SavedSongEntry = {
  /** Stable unique identifier (e.g. "enchor:<md5>", "preset:<id>", "local:<id>", "file:<key>"). */
  id: string;
  kind: SongSourceKind;
  title: string;
  artist: string;
  charter?: string;
  durationLabel?: string;
  albumArtUrl?: string | null;
  presetId?: string;
  localChartId?: string;
  enchorHit?: DrumChartHit;
  fileName?: string;
  openedAt: number;
  favoritedAt?: number;
  /** Last saved tempo and mixer settings for this song on this profile. */
  prefs?: SongPlaybackPrefs;
};

export type SongShelfState = {
  /** Most recently opened first, capped at MAX_HISTORY_SONGS (10). */
  history: SavedSongEntry[];
  /** Most recently favorited first (newest -> oldest). */
  favorites: SavedSongEntry[];
  /** Identifier of the last opened song for automatic restore on page reload. */
  lastSongId: string | null;
};

export function emptySongShelf(): SongShelfState {
  return { history: [], favorites: [], lastSongId: null };
}

/** Build a stable file song ID from filename and byte size. */
export function fileSongId(name: string, byteLength: number): string {
  const clean = name.trim().toLowerCase().replace(/\s+/g, " ");
  return `file:${clean}:${Math.max(0, Math.floor(byteLength))}`;
}

export function presetSongId(presetId: string): string {
  return `preset:${presetId}`;
}

export function enchorSongId(md5: string): string {
  return `enchor:${md5.trim().toLowerCase()}`;
}

export function localChartSongId(chartId: string): string {
  return `local:${chartId}`;
}

/** Accept only safe same-origin Enchor proxy cover URLs. */
export function sanitizeCoverUrl(url: unknown): string | null {
  if (typeof url !== "string") return null;
  const trimmed = url.trim();
  if (!trimmed.startsWith("/enchor-files/")) return null;
  return trimmed;
}

/** Record a song open: promotes to top of history (max 10) and updates `lastSongId`. */
export function recordSongOpened(
  state: SongShelfState,
  entry: Omit<SavedSongEntry, "openedAt" | "favoritedAt">,
  nowMs: number,
): SongShelfState {
  const prevHistory = state.history.find((item) => item.id === entry.id);
  const prevFavorite = state.favorites.find((item) => item.id === entry.id);
  const keptPrefs = mergePrefs(prevHistory?.prefs ?? prevFavorite?.prefs, entry.prefs);
  const clean: SavedSongEntry = {
    ...entry,
    title: entry.title.trim() || "Sem título",
    artist: entry.artist.trim(),
    albumArtUrl: sanitizeCoverUrl(entry.albumArtUrl),
    openedAt: nowMs,
    ...(keptPrefs ? { prefs: keptPrefs } : {}),
  };
  const nextHistory = [clean, ...state.history.filter((item) => item.id !== clean.id)].slice(
    0,
    MAX_HISTORY_SONGS,
  );
  // Refresh metadata in favorites if already favorited, preserving original favoritedAt & order.
  const nextFavorites = state.favorites.map((fav) =>
    fav.id === clean.id
      ? {
          ...clean,
          favoritedAt: fav.favoritedAt ?? nowMs,
        }
      : fav,
  );
  return {
    history: nextHistory,
    favorites: nextFavorites,
    lastSongId: clean.id,
  };
}

/** Persist updated tempo/mixer prefs for a song across history and favorites. */
export function updateSongPrefs(
  state: SongShelfState,
  entry: Omit<SavedSongEntry, "openedAt" | "favoritedAt">,
  patch: SongPlaybackPrefs,
  nowMs: number,
): SongShelfState {
  const existing = findSongInShelf(state, entry.id);
  const merged = mergePrefs(existing?.prefs, patch);
  if (!merged) return state;

  if (!existing) {
    return recordSongOpened(state, { ...entry, prefs: merged }, nowMs);
  }

  return {
    ...state,
    history: state.history.map((item) => (item.id === entry.id ? { ...item, prefs: merged } : item)),
    favorites: state.favorites.map((item) => (item.id === entry.id ? { ...item, prefs: merged } : item)),
  };
}

/** Merge a saved TrackMix onto the currently available MixRows without dangling solo/mute IDs. */
export function resolveSavedTrackMix(
  saved: TrackMix | undefined,
  rows: readonly MixRow[],
  fallback: TrackMix,
): TrackMix {
  if (!saved) return fallback;
  const validIds = new Set(rows.map((row) => row.id));
  const muted: Record<string, boolean> = { ...fallback.muted };
  for (const row of rows) {
    if (typeof saved.muted[row.id] === "boolean") {
      muted[row.id] = saved.muted[row.id];
    }
  }
  const solo = saved.solo && validIds.has(saved.solo) ? saved.solo : null;
  return { muted, solo };
}

function mergePrefs(
  base: SongPlaybackPrefs | undefined,
  patch: SongPlaybackPrefs | undefined,
): SongPlaybackPrefs | undefined {
  if (!base && !patch) return undefined;
  const next: SongPlaybackPrefs = {
    ...(base ?? {}),
    ...(patch ?? {}),
  };
  if (patch?.trackMix) {
    next.trackMix = {
      muted: { ...patch.trackMix.muted },
      solo: patch.trackMix.solo,
    };
  } else if (base?.trackMix) {
    next.trackMix = {
      muted: { ...base.trackMix.muted },
      solo: base.trackMix.solo,
    };
  }
  return next;
}

/** Toggle a song in favorites. Newly favorited songs are prepended (newest -> oldest). */
export function toggleSongFavorite(
  state: SongShelfState,
  entry: Omit<SavedSongEntry, "openedAt" | "favoritedAt">,
  nowMs: number,
): SongShelfState {
  const exists = state.favorites.some((item) => item.id === entry.id);
  if (exists) {
    return {
      ...state,
      favorites: state.favorites.filter((item) => item.id !== entry.id),
    };
  }
  const existingHistory = state.history.find((item) => item.id === entry.id);
  const fav: SavedSongEntry = {
    ...entry,
    title: entry.title.trim() || "Sem título",
    artist: entry.artist.trim(),
    albumArtUrl: sanitizeCoverUrl(entry.albumArtUrl ?? existingHistory?.albumArtUrl),
    openedAt: existingHistory?.openedAt ?? nowMs,
    favoritedAt: nowMs,
    ...(existingHistory?.prefs || entry.prefs ? { prefs: mergePrefs(existingHistory?.prefs, entry.prefs) } : {}),
  };
  return {
    ...state,
    favorites: [fav, ...state.favorites],
  };
}

export function isSongFavorite(state: SongShelfState, id: string | null | undefined): boolean {
  if (!id) return false;
  return state.favorites.some((item) => item.id === id);
}

export function findSongInShelf(state: SongShelfState, id: string | null | undefined): SavedSongEntry | null {
  if (!id) return null;
  return (
    state.history.find((item) => item.id === id) ??
    state.favorites.find((item) => item.id === id) ??
    null
  );
}

/** All song IDs currently referenced by history, favorites, or lastSongId (for IndexedDB GC). */
export function referencedSongIds(state: SongShelfState): Set<string> {
  const ids = new Set<string>();
  for (const item of state.history) ids.add(item.id);
  for (const item of state.favorites) ids.add(item.id);
  if (state.lastSongId) ids.add(state.lastSongId);
  return ids;
}

export function serializeSongShelf(state: SongShelfState): string {
  return JSON.stringify(state);
}

export function parseSongShelf(raw: string | null): SongShelfState {
  if (!raw) return emptySongShelf();
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return emptySongShelf();
    const record = parsed as Record<string, unknown>;
    const history = Array.isArray(record.history)
      ? record.history.map(parseEntry).filter((x): x is SavedSongEntry => x != null).slice(0, MAX_HISTORY_SONGS)
      : [];
    const favorites = Array.isArray(record.favorites)
      ? record.favorites
          .map(parseEntry)
          .filter((x): x is SavedSongEntry => x != null)
          .sort((a, b) => (b.favoritedAt ?? b.openedAt) - (a.favoritedAt ?? a.openedAt))
      : [];
    const lastSongId = typeof record.lastSongId === "string" && record.lastSongId ? record.lastSongId : null;
    return { history, favorites, lastSongId };
  } catch {
    return emptySongShelf();
  }
}

function parseEntry(value: unknown): SavedSongEntry | null {
  if (!value || typeof value !== "object") return null;
  const r = value as Record<string, unknown>;
  if (typeof r.id !== "string" || !r.id) return null;
  if (r.kind !== "enchor" && r.kind !== "file" && r.kind !== "local" && r.kind !== "preset") return null;
  if (typeof r.title !== "string") return null;
  const artist = typeof r.artist === "string" ? r.artist : "";
  const openedAt = typeof r.openedAt === "number" && Number.isFinite(r.openedAt) ? r.openedAt : 0;
  const favoritedAt =
    typeof r.favoritedAt === "number" && Number.isFinite(r.favoritedAt) ? r.favoritedAt : undefined;
  return {
    id: r.id,
    kind: r.kind,
    title: r.title.trim() || "Sem título",
    artist: artist.trim(),
    charter: typeof r.charter === "string" ? r.charter : undefined,
    durationLabel: typeof r.durationLabel === "string" ? r.durationLabel : undefined,
    albumArtUrl: sanitizeCoverUrl(r.albumArtUrl),
    presetId: typeof r.presetId === "string" ? r.presetId : undefined,
    localChartId: typeof r.localChartId === "string" ? r.localChartId : undefined,
    enchorHit: parseEnchorHit(r.enchorHit),
    fileName: typeof r.fileName === "string" ? r.fileName : undefined,
    openedAt,
    favoritedAt,
    prefs: parseSongPrefs(r.prefs),
  };
}

function parseSongPrefs(value: unknown): SongPlaybackPrefs | undefined {
  if (!value || typeof value !== "object") return undefined;
  const r = value as Record<string, unknown>;
  const out: SongPlaybackPrefs = {};
  if (typeof r.speed === "number" && Number.isFinite(r.speed) && r.speed > 0 && r.speed <= 4) {
    out.speed = r.speed;
  }
  if (typeof r.bpm === "number" && Number.isFinite(r.bpm) && r.bpm > 0 && r.bpm <= 600) {
    out.bpm = Math.round(r.bpm);
  }
  if (r.listenMode === "song" || r.listenMode === "stems" || r.listenMode === "none") {
    out.listenMode = r.listenMode;
  }
  if (r.trackMix && typeof r.trackMix === "object") {
    const rawMix = r.trackMix as Record<string, unknown>;
    const muted: Record<string, boolean> = {};
    if (rawMix.muted && typeof rawMix.muted === "object") {
      for (const [k, v] of Object.entries(rawMix.muted as Record<string, unknown>)) {
        if (typeof v === "boolean") muted[k] = v;
      }
    }
    const solo = typeof rawMix.solo === "string" && rawMix.solo ? rawMix.solo : null;
    out.trackMix = { muted, solo };
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function parseEnchorHit(value: unknown): DrumChartHit | undefined {
  if (!value || typeof value !== "object") return undefined;
  const h = value as Partial<DrumChartHit>;
  if (typeof h.md5 !== "string" || !/^[a-f0-9]{32}$/.test(h.md5)) return undefined;
  if (typeof h.downloadUrl !== "string" || !h.downloadUrl) return undefined;
  return {
    md5: h.md5,
    title: typeof h.title === "string" ? h.title : "Sem título",
    artist: typeof h.artist === "string" ? h.artist : "",
    charter: typeof h.charter === "string" ? h.charter : "",
    durationMs: typeof h.durationMs === "number" ? h.durationMs : null,
    durationLabel: typeof h.durationLabel === "string" ? h.durationLabel : "—",
    difficulties: Array.isArray(h.difficulties) ? h.difficulties : [],
    encoderVersion: typeof h.encoderVersion === "number" ? h.encoderVersion : 0,
    hasVideo: h.hasVideo === true,
    downloadUrl: h.downloadUrl,
    videoUrl: typeof h.videoUrl === "string" ? h.videoUrl : null,
    albumArtUrl: sanitizeCoverUrl(h.albumArtUrl),
    pageUrl: typeof h.pageUrl === "string" ? h.pageUrl : "",
  };
}
