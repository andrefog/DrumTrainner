import { canEditSongInPlace, canForkToAdjust, canViewSong } from "./permissions";
import type { LibrarySong, StudioProfile } from "./types";

export type LibraryEditMode = "edit" | "fork";

export type LibraryEditButtonState = {
  enabled: boolean;
  title: string;
  mode: LibraryEditMode | null;
};

export function resolveLibraryEditMode(profile: StudioProfile, song: LibrarySong): LibraryEditMode | null {
  if (!canViewSong(profile, song)) return null;
  if (canEditSongInPlace(profile, song) && song.record) return "edit";
  if (canForkToAdjust(profile, song)) return "fork";
  return null;
}

/**
 * Toolbar Editar enablement for the compositions list.
 * Exactly one selected song is required; ownership only changes the open mode.
 */
export function libraryEditButtonState(
  profile: StudioProfile,
  selected: readonly LibrarySong[],
): LibraryEditButtonState {
  if (selected.length === 0) {
    return { enabled: false, title: "Selecione 1 música para editar", mode: null };
  }
  if (selected.length > 1) {
    return { enabled: false, title: "Selecione apenas 1 música para editar", mode: null };
  }
  const song = selected[0];
  const mode = resolveLibraryEditMode(profile, song);
  if (!mode) {
    return { enabled: false, title: "Selecione 1 música para editar", mode: null };
  }
  return {
    enabled: true,
    title: mode === "fork" ? "Editar cópia" : "Editar",
    mode,
  };
}
