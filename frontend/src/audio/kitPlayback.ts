import { PIECE_ORDER } from "../pieces/mapping";
import type { PieceId } from "../types/score";

export function isFullKit(active: readonly PieceId[], all: readonly PieceId[] = PIECE_ORDER): boolean {
  if (active.length !== all.length) return false;
  const have = new Set(active);
  return all.every((id) => have.has(id));
}

export type KitAudioChoice = {
  source: "audio" | "midi";
  suspendAudio: boolean;
  warn: boolean;
};

/**
 * Recorded audio (MP3 or Demucs stems) is used only at the original tempo with a full kit.
 * Outside the original tempo (slower or faster), audio is suspended to avoid distortion and
 * playback switches to the MIDI synthesizer.
 */
export function kitAudioChoice(audioLoaded: boolean, fullKit: boolean, originalSpeed = true): KitAudioChoice {
  if (audioLoaded && !originalSpeed) return { source: "midi", suspendAudio: true, warn: false };
  if (audioLoaded && fullKit) return { source: "audio", suspendAudio: false, warn: false };
  if (audioLoaded && !fullKit) return { source: "midi", suspendAudio: true, warn: true };
  return { source: "midi", suspendAudio: false, warn: false };
}

/** Notes the drum synth may play. Active when recorded audio is suspended (partial kit or altered tempo) or guide is on. */
export function voicedPieces(args: {
  audioLoaded: boolean;
  fullKit: boolean;
  guide: boolean;
  enabled: readonly PieceId[];
  originalSpeed?: boolean;
}): PieceId[] {
  const original = args.originalSpeed ?? true;
  if (args.audioLoaded && !original) return [...args.enabled];
  if (args.audioLoaded && args.fullKit) return args.guide ? [...args.enabled] : [];
  if ((args.audioLoaded && !args.fullKit) || args.guide) return [...args.enabled];
  return [];
}
