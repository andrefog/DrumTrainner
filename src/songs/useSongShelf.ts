import { useCallback, useState } from "react";
import type { NamedBytes } from "../import/bytes";
import type { Song } from "../song/types";
import {
  findSongInShelf,
  isSongFavorite,
  recordSongOpened,
  toggleSongFavorite,
  updateSongPrefs,
  type SavedSongEntry,
  type SongPlaybackPrefs,
  type SongShelfState,
} from "./shelf";
import {
  allProfilesReferencedSongIds,
  pruneSongPayloads,
  readShelfState,
  readSongPayload,
  writeLocalPayload,
  writePackagePayload,
  writeShelfState,
} from "./shelfStore";

export type SongPayloadInput =
  | { kind: "package"; files: readonly NamedBytes[] }
  | { kind: "local"; song: Song };

/** Per-profile song shelf (last song, 10-item history, newest-first favorites). */
export function useSongShelf(profileId: string | null) {
  const [holder, setHolder] = useState<{ profileId: string | null; state: SongShelfState }>(() => ({
    profileId,
    state: readShelfState(profileId),
  }));

  if (holder.profileId !== profileId) {
    setHolder({ profileId, state: readShelfState(profileId) });
  }
  const state = holder.profileId === profileId ? holder.state : readShelfState(profileId);

  const persistPayload = useCallback((id: string, payload?: SongPayloadInput) => {
    if (!payload) return;
    if (payload.kind === "package") {
      void writePackagePayload(id, payload.files).catch(() => {});
    } else {
      void writeLocalPayload(id, payload.song).catch(() => {});
    }
  }, []);

  const recordOpen = useCallback(
    (entry: Omit<SavedSongEntry, "openedAt" | "favoritedAt">, payload?: SongPayloadInput) => {
      if (!profileId) return;
      persistPayload(entry.id, payload);
      setHolder((current) => {
        const base = current.profileId === profileId ? current.state : readShelfState(profileId);
        const next = recordSongOpened(base, entry, Date.now());
        writeShelfState(profileId, next);
        void pruneSongPayloads(allProfilesReferencedSongIds()).catch(() => {});
        return { profileId, state: next };
      });
    },
    [persistPayload, profileId],
  );

  const toggleFavorite = useCallback(
    (entry: Omit<SavedSongEntry, "openedAt" | "favoritedAt">, payload?: SongPayloadInput) => {
      if (!profileId) return;
      setHolder((current) => {
        const base = current.profileId === profileId ? current.state : readShelfState(profileId);
        const adding = !isSongFavorite(base, entry.id);
        if (adding) persistPayload(entry.id, payload);
        const next = toggleSongFavorite(base, entry, Date.now());
        writeShelfState(profileId, next);
        void pruneSongPayloads(allProfilesReferencedSongIds()).catch(() => {});
        return { profileId, state: next };
      });
    },
    [persistPayload, profileId],
  );

  const patchSongPrefs = useCallback(
    (entry: Omit<SavedSongEntry, "openedAt" | "favoritedAt">, patch: SongPlaybackPrefs) => {
      if (!profileId) return;
      setHolder((current) => {
        const base = current.profileId === profileId ? current.state : readShelfState(profileId);
        const next = updateSongPrefs(base, entry, patch, Date.now());
        writeShelfState(profileId, next);
        return { profileId, state: next };
      });
    },
    [profileId],
  );

  const isFavorite = useCallback(
    (id: string | null | undefined) => isSongFavorite(state, id),
    [state],
  );

  const entryById = useCallback(
    (id: string | null | undefined) => findSongInShelf(state, id),
    [state],
  );

  return {
    history: state.history,
    favorites: state.favorites,
    lastSongId: state.lastSongId,
    recordOpen,
    toggleFavorite,
    patchSongPrefs,
    isFavorite,
    entryById,
    readPayload: readSongPayload,
  };
}
