import type { PermissionSong, StudioProfile } from "./types";

function isCustom(song: PermissionSong): boolean {
  return !song.official;
}

function isOwner(profile: StudioProfile, song: PermissionSong): boolean {
  return Boolean(song.ownerProfileId) && song.ownerProfileId === profile.id;
}

/**
 * Identical protection rules for every profile (`adult` and `kids`).
 * Never depends on `themeId` or `theme.category`.
 */
export function canViewSong(profile: StudioProfile, song: PermissionSong): boolean {
  if (song.official) return true;
  if (song.visibility === "public") return true;
  return isOwner(profile, song);
}

/** In-place edit is reserved for the owner of a custom song. */
export function canEditSongInPlace(profile: StudioProfile, song: PermissionSong): boolean {
  return isCustom(song) && isOwner(profile, song);
}

/**
 * Any profile may fork a visible song they do not own, including official songs.
 * Saving creates a new private copy; the original stays untouched.
 */
export function canForkToAdjust(profile: StudioProfile, song: PermissionSong): boolean {
  if (!canViewSong(profile, song)) return false;
  if (song.official) return true;
  return !isOwner(profile, song);
}

/** Delete or toggle Privada/Pública — owner of a custom song only. */
export function canManageSong(profile: StudioProfile, song: PermissionSong): boolean {
  return isCustom(song) && isOwner(profile, song);
}

export function canExportSong(profile: StudioProfile, song: PermissionSong): boolean {
  return canViewSong(profile, song);
}
