import { PIECE_ORDER } from "../pieces/mapping";
import type { PieceId } from "../types/score";

export function isFullKit(active: readonly PieceId[], all: readonly PieceId[] = PIECE_ORDER): boolean {
  if (active.length !== all.length) return false;
  const have = new Set(active);
  return all.every((id) => have.has(id));
}

export type KitAudioChoice = {
  source: "audio" | "midi";
  /** True only when full-mix audio without separated stems must be suspended for a partial kit. */
  suspendAudio: boolean;
  /** True when separated stems stay active and only the drum track swaps to WAV/synth samples. */
  replaceDrumStemOnly?: boolean;
  warn: boolean;
};

/**
 * Decides how recorded audio reacts when kit pieces are enabled/disabled:
 * - Full kit + audio loaded: recorded audio plays normally (`suspendAudio: false`).
 * - Partial kit + separated stems: keep vocals, guitar, bass, etc. playing (`suspendAudio: false`),
 *   swapping ONLY the drum track (`replaceDrumStemOnly: true`) when the drum channel is active.
 * - Partial kit + single unseparated mix: suspend the mixed track (`suspendAudio: true`) and
 *   fall back to WAV/MIDI drum samples (only if audio/drums are not muted).
 */
export function kitAudioChoice(
  audioLoaded: boolean,
  fullKit: boolean,
  separatedStems = false,
): KitAudioChoice {
  if (audioLoaded && fullKit) return { source: "audio", suspendAudio: false, warn: false };
  if (audioLoaded && !fullKit) {
    if (separatedStems) {
      return { source: "audio", suspendAudio: false, replaceDrumStemOnly: true, warn: false };
    }
    return { source: "midi", suspendAudio: true, warn: true };
  }
  return { source: "midi", suspendAudio: false, warn: false };
}

/**
 * Notes the drum sample/synth engine may play.
 * Respects drum channel mute: if `drumsChannelOn` is false, disabling a piece on the
 * bottom bar NEVER turns drum audio on (it only disables judging/scoring for that piece).
 */
export function voicedPieces(args: {
  audioLoaded: boolean;
  fullKit: boolean;
  guide: boolean;
  enabled: readonly PieceId[];
  /** When false (drum channel muted in mixer), WAV/synth drum replacement stays silent. */
  drumsChannelOn?: boolean;
}): PieceId[] {
  const drumsAllowed = args.drumsChannelOn ?? true;
  if (!drumsAllowed) return [];
  if (args.audioLoaded && args.fullKit) return args.guide ? [...args.enabled] : [];
  if ((args.audioLoaded && !args.fullKit) || args.guide) return [...args.enabled];
  return [];
}
