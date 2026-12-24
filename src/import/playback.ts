import type { ScoreAudio } from "../types/score";
import { isDrumStemSet, type AudioRole } from "./audioFiles";

export type { AudioRole };

export type AudioChoice = "none" | "stems" | AudioRole | "file";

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
  if (choice === "stems") return stemPackageAudio(urls);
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

/**
 * Isolated stems play on their own buses. The full mix, when it is a different
 * file, is the backing URL so the mixer can offer Mix completo without doubling drums.
 */
export function stemPackageAudio(urls: Partial<Record<AudioRole, string>>): ScoreAudio {
  const guitar = urls.other ?? null;
  const drumless = urls.no_drums ?? urls.backing ?? null;
  const accompaniment = guitar ?? drumless;
  const mix = urls.mix ?? null;
  return {
    drums: urls.drums ?? null,
    bass: urls.bass ?? null,
    vocals: urls.vocals ?? null,
    other: accompaniment,
    backing: mix && mix !== accompaniment ? mix : null,
  };
}

/** Drum stem plus a real accompaniment bus, not the full mix played as "other". */
export function isSeparateStemAudio(audio: ScoreAudio): boolean {
  if (!audio.drums) return false;
  const otherIsFullMix = Boolean(audio.other && audio.backing && audio.other === audio.backing);
  if (audio.bass || audio.vocals) return true;
  return Boolean(audio.other) && !otherIsFullMix;
}

export function defaultAudioChoice(roles: AudioRole[]): AudioChoice {
  if (isDrumStemSet(roles)) return "stems";
  if (roles.includes("mix")) return "mix";
  if (roles.includes("backing")) return "backing";
  if (roles.includes("no_drums")) return "no_drums";
  if (roles.includes("other")) return "other";
  if (roles.includes("bass")) return "bass";
  if (roles.includes("vocals")) return "vocals";
  if (roles.includes("drums")) return "drums";
  return "none";
}

export const AUDIO_ROLE_LABELS: Record<AudioRole, string> = {
  mix: "Mix completo",
  backing: "Playback",
  no_drums: "Sem bateria",
  drums: "Só a bateria",
  bass: "Baixo",
  vocals: "Voz",
  other: "Guitarra / ritmo",
};
