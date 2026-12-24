import type { ScoreAudio, StemId } from "../types/score";

export type StemMuteState = Record<StemId, boolean>;

/** Default: accompaniment on, drums guide off. */
export const DEFAULT_STEM_MUTE: StemMuteState = {
  vocals: false,
  other: false,
  bass: false,
  drums: true,
};

export const STEM_URL_KEYS: Record<StemId, keyof ScoreAudio> = {
  drums: "drums",
  bass: "bass",
  other: "other",
  vocals: "vocals",
};

export const MIXER_STEM_IDS: StemId[] = ["vocals", "bass", "other", "drums"];

/**
 * True when the score `audio` contract already has stem URLs the mixer can use.
 * UI should enable Ouvir/Solo from this — do not wait on decode timing.
 */
export function scoreHasMixerAudio(audio: ScoreAudio | null | undefined): boolean {
  if (!audio) return false;
  const named = MIXER_STEM_IDS.map((id) => audio[STEM_URL_KEYS[id]]).filter(
    (url): url is string => typeof url === "string" && url.length > 0,
  );
  if (named.length >= 2) return true;
  if (audio.drums && audio.backing) return true;
  if (named.length >= 1 && audio.backing) return true;
  return false;
}

/** Backing URL that is not already one of the stem buses. That file is the full mix. */
export function distinctFullMix(audio: ScoreAudio, entries: { url: string }[]): string | null {
  if (!audio.backing) return null;
  if (entries.some((entry) => entry.url === audio.backing)) return null;
  return audio.backing;
}

export function stemEntries(audio: ScoreAudio): { id: StemId; url: string }[] {
  const entries: { id: StemId; url: string }[] = [];
  for (const id of MIXER_STEM_IDS) {
    const url = audio[STEM_URL_KEYS[id]];
    if (url) entries.push({ id, url });
  }
  if (entries.length <= 1 && audio.backing && !entries.some((entry) => entry.id === "other")) {
    entries.push({ id: "other", url: audio.backing });
  }
  return entries;
}

/** Why a file position cannot start a buffer. */
export function playbackSkipReason(filePos: number, durations: number[]): "past-end" | null {
  const longest = durations.reduce((max, dur) => Math.max(max, dur), 0);
  if (longest > 0 && filePos >= longest - 0.02) return "past-end";
  return null;
}
