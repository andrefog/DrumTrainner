export type DrumBed = "separated" | "full-mix" | "none";

export type GuideDrumPlan = {
  /** Null when there is no isolated drum stem to open or close. */
  stemMuted: boolean | null;
  /** Synth guide. Off when the drum stem itself is the guide, so the kit is not doubled. */
  midiGuide: boolean;
  /** The recorded drums are baked into the mix, so the toggle cannot remove them. */
  offerSeparation: boolean;
};

/**
 * "Ouvir guia" against the audio that is actually loaded.
 * A partial kit already drops the mp3 and speaks MIDI; the stem stays shut so
 * restoring the full kit does not surprise her with the recorded drums.
 * On separated stems, the real drum stem is always used (including at altered tempos via time-stretch).
 */
export function guideDrumPlan(input: {
  guide: boolean;
  bed: DrumBed;
  kitSuspended: boolean;
}): GuideDrumPlan {
  if (input.kitSuspended) {
    return { stemMuted: true, midiGuide: input.guide, offerSeparation: false };
  }
  if (input.bed === "separated") {
    return { stemMuted: !input.guide, midiGuide: false, offerSeparation: false };
  }
  if (input.bed === "full-mix") {
    return { stemMuted: null, midiGuide: input.guide, offerSeparation: true };
  }
  return { stemMuted: null, midiGuide: input.guide, offerSeparation: false };
}

export function drumBedOf(mode: "song" | "none" | "stems", separated: boolean, hasSongAudio: boolean): DrumBed {
  if (mode === "stems" && separated) return "separated";
  if (mode === "song" && hasSongAudio) return "full-mix";
  return "none";
}

export const FULL_MIX_DRUMS_NOTE = "A bateria está dentro da música. Separar tira só ela.";
