import { describe, expect, it } from "vitest";
import {
  MAX_HISTORY_SONGS,
  emptySongShelf,
  enchorSongId,
  findSongInShelf,
  isSongFavorite,
  parseSongShelf,
  presetSongId,
  recordSongOpened,
  referencedSongIds,
  resolveSavedTrackMix,
  sanitizeCoverUrl,
  serializeSongShelf,
  toggleSongFavorite,
  updateSongPrefs,
} from "./shelf";
import { allProfilesReferencedSongIds, readShelfState, shelfStorageKey, writeShelfState } from "./shelfStore";

describe("song shelf (history, favorites, last song)", () => {
  it("keeps at most 10 unique songs in history ordered most-recent first and tracks lastSongId", () => {
    let state = emptySongShelf();
    for (let i = 1; i <= 13; i++) {
      state = recordSongOpened(
        state,
        { id: presetSongId(`song-${i}`), kind: "preset", title: `Song ${i}`, artist: "" },
        i * 1000,
      );
    }

    expect(state.history).toHaveLength(MAX_HISTORY_SONGS);
    expect(state.history[0].id).toBe("preset:song-13");
    expect(state.history[9].id).toBe("preset:song-4");
    expect(state.lastSongId).toBe("preset:song-13");

    // Re-opening an older song moves it to the top without duplicating
    state = recordSongOpened(
      state,
      { id: presetSongId("song-6"), kind: "preset", title: "Song 6", artist: "" },
      99_000,
    );
    expect(state.history).toHaveLength(MAX_HISTORY_SONGS);
    expect(state.history[0].id).toBe("preset:song-6");
    expect(state.lastSongId).toBe("preset:song-6");
    expect(state.history.filter((s) => s.id === "preset:song-6")).toHaveLength(1);
  });

  it("orders favorites from most recently added to oldest and toggles cleanly", () => {
    let state = emptySongShelf();
    const a = { id: enchorSongId("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"), kind: "enchor" as const, title: "Alpha", artist: "Band A" };
    const b = { id: enchorSongId("bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"), kind: "enchor" as const, title: "Beta", artist: "Band B" };
    const c = { id: enchorSongId("cccccccccccccccccccccccccccccccc"), kind: "enchor" as const, title: "Gamma", artist: "Band C" };

    state = toggleSongFavorite(state, a, 100);
    state = toggleSongFavorite(state, b, 200);
    state = toggleSongFavorite(state, c, 300);

    expect(state.favorites.map((s) => s.title)).toEqual(["Gamma", "Beta", "Alpha"]);
    expect(isSongFavorite(state, b.id)).toBe(true);

    // Toggling removes from favorites
    state = toggleSongFavorite(state, b, 400);
    expect(state.favorites.map((s) => s.title)).toEqual(["Gamma", "Alpha"]);
    expect(isSongFavorite(state, b.id)).toBe(false);
  });

  it("round-trips through JSON safely and rejects unsafe albumArtUrl values", () => {
    let state = emptySongShelf();
    state = recordSongOpened(
      state,
      {
        id: enchorSongId("1234567890abcdef1234567890abcdef"),
        kind: "enchor",
        title: "Sad But True",
        artist: "Metallica",
        albumArtUrl: "/enchor-files/1234567890abcdef1234567890abcdef.jpg",
      },
      5000,
    );
    state = toggleSongFavorite(state, state.history[0], 6000);

    const parsed = parseSongShelf(serializeSongShelf(state));
    expect(parsed.lastSongId).toBe(state.lastSongId);
    expect(parsed.history[0].albumArtUrl).toBe("/enchor-files/1234567890abcdef1234567890abcdef.jpg");
    expect(findSongInShelf(parsed, parsed.lastSongId)?.title).toBe("Sad But True");
    expect(referencedSongIds(parsed).has(state.history[0].id)).toBe(true);

    expect(sanitizeCoverUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeCoverUrl("https://evil.example/a.png")).toBeNull();
    expect(sanitizeCoverUrl("/enchor-files/abc.jpg")).toBe("/enchor-files/abc.jpg");
  });

  it("isolates history, favorites, and lastSongId per profile while keeping shared IDB references", () => {
    const store = new Map<string, string>();
    const prevStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        get length() {
          return store.size;
        },
        key: (index: number) => [...store.keys()][index] ?? null,
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, value);
        },
        removeItem: (key: string) => {
          store.delete(key);
        },
      },
    });
    try {
      const adultSong = recordSongOpened(
        emptySongShelf(),
        { id: enchorSongId("11111111111111111111111111111111"), kind: "enchor", title: "Sad But True", artist: "Metallica" },
        1000,
      );
      writeShelfState("adult-1", adultSong);

      const kidSong = recordSongOpened(
        emptySongShelf(),
        { id: presetSongId("groove_verso"), kind: "preset", title: "Groove do verso", artist: "" },
        2000,
      );
      writeShelfState("kid-1", kidSong);

      expect(shelfStorageKey("adult-1")).not.toBe(shelfStorageKey("kid-1"));
      expect(readShelfState("adult-1").lastSongId).toBe("enchor:11111111111111111111111111111111");
      expect(readShelfState("kid-1").lastSongId).toBe("preset:groove_verso");
      expect(readShelfState("kid-2").lastSongId).toBeNull();

      const allIds = allProfilesReferencedSongIds();
      expect(allIds.has("enchor:11111111111111111111111111111111")).toBe(true);
      expect(allIds.has("preset:groove_verso")).toBe(true);
    } finally {
      if (prevStorage) Object.defineProperty(globalThis, "localStorage", prevStorage);
      else delete (globalThis as { localStorage?: unknown }).localStorage;
    }
  });

  it("persists per-song speed/BPM and mixer state (mute + solo) across reopen and JSON round-trip", () => {
    const entry = {
      id: enchorSongId("22222222222222222222222222222222"),
      kind: "enchor" as const,
      title: "Sad But True",
      artist: "Metallica",
    };
    let state = recordSongOpened(emptySongShelf(), entry, 1000);
    state = toggleSongFavorite(state, entry, 1500);
    state = updateSongPrefs(
      state,
      entry,
      {
        speed: 0.75,
        listenMode: "stems",
        trackMix: {
          muted: { drums: false, other: false, bass: true, vocals: true },
          solo: null,
        },
      },
      2000,
    );

    // Re-opening the song preserves its saved tempo and mixer prefs
    state = recordSongOpened(state, entry, 5000);
    const parsed = parseSongShelf(serializeSongShelf(state));
    expect(parsed.history[0].prefs).toEqual({
      speed: 0.75,
      listenMode: "stems",
      trackMix: {
        muted: { drums: false, other: false, bass: true, vocals: true },
        solo: null,
      },
    });
    expect(parsed.favorites[0].prefs?.speed).toBe(0.75);

    // Resolving saved TrackMix ignores stale track IDs while keeping valid mutes/solo
    const rows = [
      { id: "drums", label: "Bateria", kind: "audio" as const, stem: "drums" as const },
      { id: "other", label: "Guitarra", kind: "audio" as const, stem: "other" as const },
      { id: "bass", label: "Baixo", kind: "audio" as const, stem: "bass" as const },
    ];
    const resolved = resolveSavedTrackMix(
      { muted: { drums: false, other: false, bass: true, ghost: true }, solo: "other" },
      rows,
      { muted: { drums: true, other: false, bass: false }, solo: null },
    );
    expect(resolved).toEqual({
      muted: { drums: false, other: false, bass: true },
      solo: "other",
    });

    const staleSolo = resolveSavedTrackMix(
      { muted: {}, solo: "missing_track" },
      rows,
      { muted: { drums: true, other: false, bass: false }, solo: null },
    );
    expect(staleSolo.solo).toBeNull();
  });
});
