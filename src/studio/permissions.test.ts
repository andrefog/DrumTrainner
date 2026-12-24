import { describe, expect, it } from "vitest";
import { createMemoryCustomSongsRepository } from "./customSongsStorage";
import {
  canEditSongInPlace,
  canExportSong,
  canForkToAdjust,
  canManageSong,
  canViewSong,
} from "./permissions";
import { openForkSession, saveEditorSession } from "./session";
import { emptyChart, type CustomSongRecord, type LibrarySong, type PermissionSong, type StudioProfile } from "./types";

const adult: StudioProfile = { id: "adult-1", name: "Ana", experienceMode: "adult", themeId: "studio-dark" };
const kids: StudioProfile = { id: "kids-1", name: "Bia", experienceMode: "kids", themeId: "kids-pink-pop" };
const other: StudioProfile = { id: "other-1", name: "Caio", experienceMode: "adult", themeId: "studio-light" };

function official(): PermissionSong {
  return { id: "preset:groove_verso", official: true, ownerProfileId: null, visibility: "public" };
}

function publicSong(owner: StudioProfile): PermissionSong {
  return { id: "pub-1", official: false, ownerProfileId: owner.id, visibility: "public" };
}

function libraryFrom(song: PermissionSong, ownerName: string): LibrarySong {
  return {
    ...song,
    title: "Groove",
    artist: "",
    bpm: 100,
    barCount: 1,
    ownerName,
    chart: emptyChart("Groove"),
  };
}

describe("studio permissions", () => {
  it("never lets kids or adult edit, toggle, or delete official or another profile's public song", () => {
    for (const profile of [adult, kids]) {
      for (const song of [official(), publicSong(other)]) {
        expect(canViewSong(profile, song)).toBe(true);
        expect(canEditSongInPlace(profile, song)).toBe(false);
        expect(canManageSong(profile, song)).toBe(false);
        expect(canExportSong(profile, song)).toBe(true);
        expect(canForkToAdjust(profile, song)).toBe(true);
      }
    }
  });

  it("lets both profiles fork into an independent private copy without mutating the original", async () => {
    const repo = createMemoryCustomSongsRepository();
    const original: CustomSongRecord = {
      id: "pub-1",
      ownerProfileId: other.id,
      ownerNameSnapshot: other.name,
      visibility: "public",
      origin: "composed",
      createdAt: 1,
      updatedAt: 1,
      chart: emptyChart("Original"),
    };
    await repo.put(original);

    for (const profile of [adult, kids]) {
      const source = libraryFrom(publicSong(other), other.name);
      expect(canForkToAdjust(profile, source)).toBe(true);
      const session = openForkSession(source, profile);
      expect(session.recordId).toBeNull();
      expect((await repo.list({ viewerProfileId: profile.id })).some((row) => row.id !== original.id && row.ownerProfileId === profile.id)).toBe(false);

      const saved = await saveEditorSession(repo, session, profile, 50);
      expect(saved.id).not.toBe(original.id);
      expect(saved.ownerProfileId).toBe(profile.id);
      expect(saved.origin).toBe("adjusted");
      expect(saved.sourceSongId).toBe(source.id);
      expect(saved.visibility).toBe("private");

      const untouched = await repo.get(original.id);
      expect(untouched?.chart.title).toBe("Original");
      expect(untouched?.ownerProfileId).toBe(other.id);

      const owned = {
        id: saved.id,
        official: false,
        ownerProfileId: saved.ownerProfileId,
        visibility: saved.visibility,
      };
      expect(canEditSongInPlace(profile, owned)).toBe(true);
      expect(canManageSong(profile, owned)).toBe(true);
      expect(canExportSong(profile, owned)).toBe(true);

      await repo.put({ ...saved, visibility: "public", updatedAt: 60 });
      expect(canViewSong(other, { ...owned, visibility: "public" })).toBe(true);
      await repo.delete(saved.id);
      expect(await repo.get(saved.id)).toBeNull();
    }
  });
});
