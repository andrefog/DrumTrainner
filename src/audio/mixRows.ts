import type { InstrumentPart } from "./instrumentParts";
import { emptyTrackMix, type TrackMix } from "./trackMix";
import type { StemId } from "../types/score";

export type ListenMode = "song" | "none" | "stems";

export type MixRow = {
  id: string;
  label: string;
  stem: StemId | null;
  kind: "audio" | "midi" | "guide";
};

export const DRUM_TRACK_ID = "drums";

export function buildMixRows(input: {
  mode: ListenMode;
  separated: boolean;
  stemIds: readonly StemId[];
  parts: readonly Pick<InstrumentPart, "id" | "label">[];
  hasChart: boolean;
}): MixRow[] {
  const rows: MixRow[] = [];
  const drumsStem = input.separated && input.mode === "stems" && input.stemIds.includes("drums");
  if (input.hasChart || drumsStem) {
    rows.push({
      id: DRUM_TRACK_ID,
      label: "Bateria",
      stem: drumsStem ? "drums" : null,
      kind: drumsStem ? "audio" : "guide",
    });
  }
  if (input.mode === "song") {
    rows.push({
      id: "song",
      label: "Música",
      stem: input.stemIds.includes("other") ? "other" : null,
      kind: "audio",
    });
  } else if (input.mode === "stems") {
    if (input.stemIds.includes("vocals")) rows.push({ id: "vocals", label: "Voz", stem: "vocals", kind: "audio" });
    if (input.stemIds.includes("bass")) rows.push({ id: "bass", label: "Baixo", stem: "bass", kind: "audio" });
    if (input.stemIds.includes("other")) rows.push({ id: "other", label: "Guitarra", stem: "other", kind: "audio" });
  }
  const covered = coveredFamilies(rows);
  for (const part of input.parts) {
    if (covered.has(instrumentFamily(part.label))) continue;
    rows.push({ id: part.id, label: part.label, stem: null, kind: "midi" });
  }
  return rows;
}

/** "Baixo 2" is the same instrument as "Baixo". The number is only a MIDI disambiguator. */
export function instrumentFamily(label: string): string {
  return label.replace(/\s+\d+$/u, "");
}

/** Audio stem already on the list. The chart's MIDI twin would be a second row with its own mute. */
function coveredFamilies(rows: readonly MixRow[]): Set<string> {
  const covered = new Set<string>();
  for (const row of rows) {
    if (row.kind === "audio" && row.stem) covered.add(instrumentFamily(row.label));
  }
  return covered;
}

/** Headphones stay hidden when the only row would be the drum guide itself. */
export function showTrackList(rows: readonly MixRow[]): boolean {
  return rows.some((row) => row.id !== DRUM_TRACK_ID);
}

export function initialTrackMix(rows: readonly MixRow[], mode: ListenMode): TrackMix {
  const mix = emptyTrackMix();
  for (const row of rows) {
    if (row.id === DRUM_TRACK_ID) mix.muted[row.id] = true;
    else if (row.kind === "midi") mix.muted[row.id] = mode !== "none";
    else mix.muted[row.id] = false;
  }
  return mix;
}

export function listenChoices(input: { hasSong: boolean; hasStems: boolean }): { id: ListenMode; label: string }[] {
  const choices: { id: ListenMode; label: string }[] = [];
  if (input.hasStems) choices.push({ id: "stems", label: "Trilhas separadas" });
  if (input.hasSong) choices.push({ id: "song", label: "Música" });
  choices.push({ id: "none", label: "Tocar em MIDI" });
  return choices;
}

/**
 * Resolve whether the drum guide synth should be active when toggling ListenMode:
 * entering MIDI Mode ("none") enables drum playback via drumSampleEngine immediately;
 * returning to unseparated "song" turns off drum synth so it does not double the MP3 drums.
 */
export function nextGuideForListenMode(mode: ListenMode, currentGuide: boolean): boolean {
  if (mode === "none") return true;
  if (mode === "song") return false;
  return currentGuide;
}

/** Entering "sem áudio" opens the MIDI instruments. Leaving it closes them again. */
export function mixForListenMode(mix: TrackMix, rows: readonly MixRow[], mode: ListenMode): TrackMix {
  const muted = { ...mix.muted };
  for (const row of rows) {
    if (row.kind === "midi") muted[row.id] = mode !== "none";
    if (row.id === "song") muted[row.id] = mode !== "song";
  }
  const present = new Set(rows.map((row) => row.id));
  const solo = mix.solo && present.has(mix.solo) && !muted[mix.solo] ? mix.solo : null;
  return { muted, solo };
}
