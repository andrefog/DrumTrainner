import type { Song } from "../../song/types";
import { parseSong } from "../../song/validate";

/** Native song.json. Runs through the same validator the importer uses. */
export function songToJson(song: Song): string {
  const parsed = parseSong(song);
  if (!parsed.ok) throw new Error(parsed.errors.join(" "));
  return JSON.stringify(parsed.song, null, 2);
}
