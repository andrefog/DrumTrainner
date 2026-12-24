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
 * Recorded audio (MP3 or Demucs stems) plays whenever audio is loaded and the full kit is active,
 * including at altered tempos via the real-time AudioWorklet time-stretcher.
 * MIDI synthesis is used only for chart-only songs (no audio) or when kit pieces are disabled.
 */
export function kitAudioChoice(audioLoaded: boolean, fullKit: boolean): KitAudioChoice {
  if (audioLoaded && fullKit) return { source: "audio", suspendAudio: false, warn: false };
  if (audioLoaded && !fullKit) return { source: "midi", suspendAudio: true, warn: true };
  return { source: "midi", suspendAudio: false, warn: false };
}

/** Notes the drum synth may play. Active when the kit is partial (audio suspended) or guide is on. */
export function voicedPieces(args: {
  audioLoaded: boolean;
  fullKit: boolean;
  guide: boolean;
  enabled: readonly PieceId[];
}): PieceId[] {
  if (args.audioLoaded && args.fullKit) return args.guide ? [...args.enabled] : [];
  if ((args.audioLoaded && !args.fullKit) || args.guide) return [...args.enabled];
  return [];
}
