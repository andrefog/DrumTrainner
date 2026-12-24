import { DIFFICULTIES, type Difficulty } from "./drumMap";
import type { ImportSession } from "./session";
import type { Song } from "../song/types";

/** Difficulties that actually contain notes on this track. Expert+ only when the chart has it. */
export function presentDifficulties(session: ImportSession, track: number): Difficulty[] {
  if (!session.showDifficulty) return [];
  const ids = session.hasDoubleKick ? DIFFICULTIES : DIFFICULTIES.filter((id) => id !== "expert+");
  return ids.filter((id) => {
    try {
      return session.build(track, id).song.notes.length > 0;
    } catch {
      return false;
    }
  });
}

/** Rebuild the drum chart for a track and difficulty. Audio refs on the song stay with the package. */
export function songForChoice(session: ImportSession, track: number, difficulty: Difficulty): Song {
  return session.build(track, difficulty).song;
}
