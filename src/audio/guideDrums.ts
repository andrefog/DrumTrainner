export type DrumBed = "separated" | "full-mix" | "none";

export type GuideDrumPlan = {
  /** Null when there is no isolated drum stem to open or close. */
  stemMuted: boolean | null;
  /** Synth/WAV guide. Off when the drum stem itself is the guide or when the drum channel is muted. */
  midiGuide: boolean;
  /** The recorded drums are baked into the mix, so the toggle cannot remove them. */
  offerSeparation: boolean;
};

/**
 * Resolves drum stem vs. WAV/synth guide state against the loaded audio bed:
 * - On separated stems with a partial kit (`kitSuspended`): mute ONLY the recorded drum stem,
 *   preserve all other stems (vocals/guitar/bass), and voice WAV/synth drum samples ONLY if
 *   the drum channel itself is ON (`guide === true`). If the drum channel is muted (`guide === false`),
 *   both the drum stem and WAV/synth stay silent (disabling a piece only stops scoring it).
 * - On separated stems with the full kit: reopen the recorded drum stem whenever `guide === true`.
 */
export function guideDrumPlan(input: {
  guide: boolean;
  bed: DrumBed;
  kitSuspended: boolean;
}): GuideDrumPlan {
  if (input.kitSuspended) {
    return {
      stemMuted: input.bed === "separated" ? true : input.bed === "none" ? null : true,
      midiGuide: input.guide,
      offerSeparation: false,
    };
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
