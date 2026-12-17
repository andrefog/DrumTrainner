import type { AudioClock } from "../audio/AudioClock";
import type { HitJudge } from "../judge/HitJudge";
import type { PieceColors } from "../pieces/colors";
import type { NoteStyle } from "../prefs/uiPrefs";
import type { ScoreLoop } from "../score/ScoreLoop";
import type { ThemeId } from "../theme/themes";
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
  noteStyle: NoteStyle;
  /** Pieces on screen, left to right. Empty until the shell publishes a layout. */
  lanes: readonly PieceId[];
  colors: PieceColors;
  /** Visual theme for the highway sky and lane tints. */
  theme: ThemeId;
  /**
   * The stage already painted the shared sky behind this canvas.
   * The highway stays transparent so that one sky shows through.
   */
  stageSky: boolean;
};

/** Notes of a piece the drummer turned off. Still drawn, never scored. */
export const DISABLED_NOTE_ALPHA = 0.42;

export function isDimmed(enabled: ReadonlySet<PieceId> | null, piece: string): boolean {
  return enabled != null && !enabled.has(piece as PieceId);
}
