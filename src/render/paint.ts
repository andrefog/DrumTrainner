import type { AudioClock } from "../audio/AudioClock";
import type { HitJudge } from "../judge/HitJudge";
import type { PieceColors } from "../pieces/colors";
import type { NoteStyle } from "../prefs/uiPrefs";
import type { ScoreLoop } from "../score/ScoreLoop";
import type { ExperienceMode, ThemeDefinition, ThemeId } from "../theme/themes";
import type { PieceId } from "../types/score";
import type { FloorMagicController } from "./floorMagic";

export type Paint = {
  /** Background layer canvas (lanes, dividers, beat lines, hit line, floor magic). */
  ctx: CanvasRenderingContext2D;
  /** Foreground layer canvas (falling notes and impact sparks). Falls back to ctx when unattached. */
  fgCtx: CanvasRenderingContext2D;
  w: number;
  h: number;
  beat: number;
  dt: number;
  nowMs: number;
  playing: boolean;
  /** True when the pure SVG 3D arcade pads layer sits between ctx and fgCtx. */
  hasSvgPads: boolean;
  /** Decorative effects (legacy alias for noteParticles). */
  visualEffects: boolean;
  /** Star trails and hit impact particles along notes. */
  noteParticles: boolean;
  /** Animated sky/backdrop elements on themes that have animations. */
  themeAnimations: boolean;
  /** Pulsing Guitar Hero-style energy aura along 3D & 2D tracks when in Rock streak state. */
  streakGlow: boolean;
  /** True while the player is currently in Rock / high-streak state. */
  rockActive: boolean;
  magic: FloorMagicController;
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
  /** Full in-memory ThemeDefinition passed directly to 60 FPS Canvas renderers (zero getComputedStyle). */
  themeDef: ThemeDefinition;
  /** Active pedagogical/layout experience mode (strictly decoupled from theme). */
  experienceMode: ExperienceMode;
  /**
   * The stage already painted the shared sky behind this canvas.
   * The highway stays transparent so that one sky shows through.
   */
  stageSky: boolean;
  /** Whether sticking badges (R/L or D/E) should be rendered on gameplay tracks. */
  showSticking: boolean;
  /** Whether heuristic auto-sticking is enabled for songs without explicit sticking. */
  autoSticking: boolean;
  /** True -> universal R / L; false -> locale notation (D / E in pt-BR). */
  useUniversalStickingNotation: boolean;
  /** Mirror R <-> L in presentation for left-handed drummers without mutating charts. */
  leftHanded: boolean;
  /** Active locale tag for localized sticking labels. */
  locale: string;
};

/** Notes of a piece the drummer turned off. Still drawn, never scored. */
export const DISABLED_NOTE_ALPHA = 0.42;

export function isDimmed(enabled: ReadonlySet<PieceId> | null, piece: string): boolean {
  return enabled != null && !enabled.has(piece as PieceId);
}
