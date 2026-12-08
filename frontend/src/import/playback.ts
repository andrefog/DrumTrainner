import type { ScoreAudio } from "../types/score";

export type AudioRole = "mix" | "drums" | "backing" | "no_drums";

export type AudioChoice = "none" | AudioRole | "file";

/**
 * What the player should hear.
 * A full mix wins over drumless stems so a Clone Hero `song.ogg` is the default.
 * Choosing the drums file plays it (the mixer mutes the drums stem by default,
 * so a lone drums file is routed to the accompaniment bus).
 */
export function scoreAudioFromChoice(
  urls: Partial<Record<AudioRole, string>>,
  choice: AudioChoice,
  fileUrl?: string | null,
): ScoreAudio {
  const empty: ScoreAudio = { drums: null, backing: null, other: null, bass: null, vocals: null };
  if (choice === "none") return empty;
  const selected = choice === "file" ? fileUrl : urls[choice];
  if (!selected) return empty;
  if (choice === "drums") {
    return { drums: null, backing: selected, other: selected, bass: null, vocals: null };
  }
  return {
    drums: urls.drums ?? null,
    backing: selected,
    other: selected,
    bass: null,
    vocals: null,
  };
}

export function defaultAudioChoice(roles: AudioRole[]): AudioChoice {
  if (roles.includes("mix")) return "mix";
  if (roles.includes("backing")) return "backing";
  if (roles.includes("no_drums")) return "no_drums";
  if (roles.includes("drums")) return "drums";
  return "none";
}

export const AUDIO_ROLE_LABELS: Record<AudioRole, string> = {
  mix: "Mix completo",
  backing: "Playback",
  no_drums: "Sem bateria",
  drums: "Só a bateria",
};
