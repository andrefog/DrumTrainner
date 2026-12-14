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

/** A full kit may keep the mp3. A partial kit drops it and the chart is heard in MIDI. */
export function kitAudioChoice(audioLoaded: boolean, fullKit: boolean): KitAudioChoice {
  if (audioLoaded && fullKit) return { source: "audio", suspendAudio: false, warn: false };
  if (audioLoaded && !fullKit) return { source: "midi", suspendAudio: true, warn: true };
  return { source: "midi", suspendAudio: false, warn: false };
}

/** Notes the synth may play. Audio replaces that sound until the kit is no longer complete. */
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
