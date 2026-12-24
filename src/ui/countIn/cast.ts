import { PLAY_MASCOTS, type PlayMascotId } from "../mascot/mood";
import { playMascotName } from "../mascot/art";
import type { CastMember, CountCharacterId } from "./castMember";

export type { CastMember, CountCharacterId };

/**
 * Lazy count-in sprite sheets (6 square frames, 6:1 strip), one per play mascot.
 * Vite emits one chunk per sheet so only the active mascot's strip is ever fetched.
 */
const SHEET_LOADERS = import.meta.glob<string>("../../assets/countin/*-countin.webp", {
  import: "default",
});

function sheetLoaderFor(id: PlayMascotId): () => Promise<string> {
  const loader = SHEET_LOADERS[`../../assets/countin/${id}-countin.webp`];
  if (!loader) throw new Error(`Missing count-in sheet for mascot "${id}"`);
  return loader;
}

/** Count-in cast mirrors the play mascots 1:1, so the count-in always matches the active mascot. */
export const CAST: readonly CastMember[] = PLAY_MASCOTS.map((id) => ({
  id,
  label: playMascotName(id),
  aria: `${playMascotName(id)} tocando baquetas`,
  loadSheet: sheetLoaderFor(id),
}));

export function castById(id: CountCharacterId): CastMember | undefined {
  return CAST.find((member) => member.id === id);
}
