import type { MixRow } from "../audio/mixRows";
import type { ThemeId } from "../theme/themes";
import { resolveStemInstrument, type BandInstrumentId, type IconTheme } from "./BandInstrumentIcons";

/**
 * Icon for one mixer row.
 * A stem id wins over the display label: Demucs "other" is labeled "Guitarra" but stays the other icon.
 * The full-mix row is "Música" and uses that same other icon.
 * MIDI parts have no stem, so the label (Baixo, Teclado, Violino) decides.
 */
export function iconForMixRow(row: Pick<MixRow, "id" | "label" | "stem">): BandInstrumentId {
  if (row.id === "song") return "other";
  if (row.stem) return resolveStemInstrument(row.stem);
  const fromLabel = resolveStemInstrument(row.label);
  if (fromLabel !== "other") return fromLabel;
  return resolveStemInstrument(row.id);
}

/** Infantil uses its drawing. Claro and Escuro use the dark drawing; the track panel is dark, so the strokes stay readable. */
export function bandIconTheme(theme: ThemeId): IconTheme {
  return theme === "infantil" ? "infantil" : "dark";
}
