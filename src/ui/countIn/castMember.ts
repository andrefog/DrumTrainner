import type { PlayMascotId } from "../mascot/mood";

/** One count-in character. The sheet loads only when this character is shown. */
export type CastMember = {
  id: PlayMascotId;
  /** PT-BR display name. */
  label: string;
  /** Accessible name while the sprite is on screen. */
  aria: string;
  loadSheet: () => Promise<string>;
};

/** The count-in character is always the session's play mascot. */
export type CountCharacterId = PlayMascotId;
