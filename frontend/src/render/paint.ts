import type { AudioClock } from "../audio/AudioClock";
import type { HitJudge } from "../judge/HitJudge";
import type { ScoreLoop } from "../score/ScoreLoop";
import type { PieceId } from "../types/score";

export type Paint = {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  beat: number;
  clock: AudioClock;
  loop: ScoreLoop;
  judge: HitJudge;
  colored: boolean;
  enabled: ReadonlySet<PieceId> | null;
  visibleBeats: number;
};

export function isDimmed(enabled: ReadonlySet<PieceId> | null, piece: string): boolean {
  return enabled != null && !enabled.has(piece as PieceId);
}
