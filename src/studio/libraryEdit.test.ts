import { describe, expect, it } from "vitest";
import { officialSongById } from "./catalog";
import { libraryEditButtonState } from "./libraryEdit";
import { emptyChart, type CustomSongRecord, type LibrarySong, type StudioProfile } from "./types";

const adult: StudioProfile = { id: "adult-1", name: "Ana", experienceMode: "adult", themeId: "studio-dark" };
const kids: StudioProfile = { id: "kids-1", name: "Bia", experienceMode: "kids", themeId: "kids-pink-pop" };

function ownedSong(profile: StudioProfile): LibrarySong {
  const record: CustomSongRecord = {
    id: "own-1",
    ownerProfileId: profile.id,
    ownerNameSnapshot: profile.name,
    visibility: "private",
    origin: "composed",
    createdAt: 1,
    updatedAt: 1,
    chart: emptyChart("Minha"),
  };
  return {
    id: record.id,
    official: false,
    ownerProfileId: profile.id,
    visibility: "private",
    title: "Minha",
    artist: "",
    bpm: 100,
    barCount: 1,
    ownerName: profile.name,
    origin: "composed",
    chart: record.chart,
    record,
  };
}

function otherPublic(): LibrarySong {
  return {
    id: "pub-1",
    official: false,
    ownerProfileId: "other-1",
    visibility: "public",
    title: "Pública",
    artist: "",
    bpm: 100,
    barCount: 1,
    ownerName: "Caio",
    origin: "composed",
    chart: emptyChart("Pública"),
  };
}

describe("library edit button", () => {
  it("disables Editar when nothing is selected", () => {
    for (const profile of [adult, kids]) {
      const state = libraryEditButtonState(profile, []);
      expect(state.enabled).toBe(false);
      expect(state.title).toBe("Selecione 1 música para editar");
    }
  });

  it("enables Editar for exactly one own, official, or another profile song", () => {
    const official = officialSongById("preset:groove_verso");
    expect(official).toBeTruthy();
    for (const profile of [adult, kids]) {
      expect(libraryEditButtonState(profile, [ownedSong(profile)]).enabled).toBe(true);
      expect(libraryEditButtonState(profile, [ownedSong(profile)]).mode).toBe("edit");
      expect(libraryEditButtonState(profile, [official!]).enabled).toBe(true);
      expect(libraryEditButtonState(profile, [official!]).mode).toBe("fork");
      expect(libraryEditButtonState(profile, [otherPublic()]).enabled).toBe(true);
      expect(libraryEditButtonState(profile, [otherPublic()]).mode).toBe("fork");
    }
  });

  it("disables Editar when more than one song is selected", () => {
    const official = officialSongById("preset:groove_verso")!;
    for (const profile of [adult, kids]) {
      const state = libraryEditButtonState(profile, [ownedSong(profile), official]);
      expect(state.enabled).toBe(false);
      expect(state.title).toBe("Selecione apenas 1 música para editar");
    }
  });
});
