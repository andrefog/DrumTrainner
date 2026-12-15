/** One count-in character. The sheet loads only when this character is shown. */
export type CastMember = {
  id: string;
  /** PT-BR name in the settings row. */
  label: string;
  /** Accessible name while the sprite is on screen. */
  aria: string;
  loadSheet: () => Promise<string>;
};

export type CountCharacterId = string;

/** Automático follows the theme. Any other value is a cast id. */
export type CountCharacterChoice = "auto" | CountCharacterId;
