import type { MixRow } from "../audio/mixRows";
import { getThemeById, type ExperienceMode, type ThemeId } from "../theme/themes";
import { resolveStemInstrument, type BandInstrumentId, type IconTheme } from "./BandInstrumentIcons";

/**
 * Icon the child sees next to the printed name.
 * The full mix is labeled "Música" and uses the other icon.
 * Every other row follows its label, so Demucs "other" shown as "Guitarra" is a guitar.
 */
export function iconForMixRow(row: Pick<MixRow, "id" | "label" | "stem">): BandInstrumentId {
  if (row.id === "song") return "other";
  const fromLabel = resolveStemInstrument(row.label);
  if (fromLabel !== "other") return fromLabel;
  if (row.stem) return resolveStemInstrument(row.stem);
  return resolveStemInstrument(row.id);
}

/** Kids experienceMode uses playful illustrations; adult mode uses the crisp outlined icons. */
export function bandIconTheme(theme: ThemeId, experienceMode?: ExperienceMode): IconTheme {
  const isKids = experienceMode !== undefined ? experienceMode === "kids" : getThemeById(theme).category === "kids";
  return isKids ? "infantil" : "dark";
}
