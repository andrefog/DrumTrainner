/**
 * Clone Hero / YARG audio file names shared by zip folders and `.sng` packages.
 * One role, one file: the plain name (`drums.ogg`) wins over a numbered layer (`drums_1.ogg`).
 */

export type AudioRole = "mix" | "drums" | "backing" | "no_drums" | "bass" | "vocals" | "other";

const AUDIO_EXT = new Set(["mp3", "ogg", "wav", "flac", "m4a", "aac", "opus", "webm"]);

export function fileBase(name: string): string {
  const slash = name.replace(/\\/g, "/");
  return (slash.split("/").pop() || name).toLowerCase();
}

export function fileStem(name: string): string {
  const base = fileBase(name);
  const dot = base.lastIndexOf(".");
  return dot >= 0 ? base.slice(0, dot) : base;
}

/** Role of a song-folder audio file, or null for charts, art, video, and previews. */
export function audioRoleForName(name: string): AudioRole | null {
  const base = fileBase(name);
  const dot = base.lastIndexOf(".");
  const ext = dot >= 0 ? base.slice(dot + 1) : "";
  if (!AUDIO_EXT.has(ext)) return null;
  const stem = fileStem(name);
  if (stem === "preview" || stem.startsWith("preview")) return null;
  if (stem === "crowd" || stem.startsWith("crowd")) return null;
  if (stem === "song" || stem === "mix" || stem === "full" || stem === "audio") return "mix";
  if (stem === "drums" || stem === "drum" || /^drums[_-]?\d+$/.test(stem)) return "drums";
  if (stem === "no_drums" || stem === "nodrums" || stem === "drumless" || stem === "without_drums") return "no_drums";
  if (stem === "backing") return "backing";
  if (stem === "bass" || /^bass[_-]?\d+$/.test(stem)) return "bass";
  if (stem === "vocals" || /^vocals[_-]?\d+$/.test(stem)) return "vocals";
  if (stem === "guitar" || stem === "rhythm" || stem === "keys" || /^guitar[_-]?\d+$/.test(stem)) return "other";
  return null;
}

/** Lower sorts first. Numbered layers lose to the unsuffixed stem of the same role. */
export function audioRank(name: string): number {
  const stem = fileStem(name);
  if (
    stem === "song" ||
    stem === "drums" ||
    stem === "guitar" ||
    stem === "bass" ||
    stem === "vocals" ||
    stem === "no_drums" ||
    stem === "backing"
  ) {
    return 0;
  }
  if (/^drums[_-]?\d+$/.test(stem) || /^vocals[_-]?\d+$/.test(stem) || stem === "rhythm" || stem === "keys") return 1;
  return 2;
}

/**
 * True when the package has an isolated drum stem plus accompaniment that is not
 * only the full mix. `song.ogg` + `drums.ogg` stays a stereo mix: unmuting the
 * drum stem would double the kit that is already inside the mix.
 */
export function isDrumStemSet(roles: readonly AudioRole[]): boolean {
  if (!roles.includes("drums")) return false;
  if (roles.includes("bass") || roles.includes("vocals") || roles.includes("other")) return true;
  const drumless = roles.includes("no_drums") || roles.includes("backing");
  return drumless && !roles.includes("mix");
}

export function pickAudioFiles<T extends { name: string }>(files: readonly T[]): { file: T; role: AudioRole }[] {
  const ranked = files
    .map((file) => ({ file, role: audioRoleForName(file.name) }))
    .filter((item): item is { file: T; role: AudioRole } => item.role !== null);
  ranked.sort((a, b) => audioRank(a.file.name) - audioRank(b.file.name) || a.file.name.localeCompare(b.file.name));
  const kept: { file: T; role: AudioRole }[] = [];
  const seen = new Set<AudioRole>();
  for (const item of ranked) {
    if (seen.has(item.role)) continue;
    seen.add(item.role);
    kept.push(item);
  }
  return kept;
}
