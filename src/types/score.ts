/** Shared JSON score contract (Phase 1–3). */

export type PieceId =
  | "kick"
  | "snare"
  | "hihat_closed"
  | "hihat_open"
  | "hihat_pedal"
  | "tom_high"
  | "ride"
  | "tom_mid"
  | "crash"
  | "tom_floor";

export type SectionKind = "groove" | "chorus" | "fill" | "other";

export type Section = {
  id: string;
  name: string;
  startBar: number;
  barCount: number;
  kind: SectionKind;
};

export type Hand = "R" | "L";

export type Note = {
  bar: number;
  t: number;
  piece: PieceId;
  vel?: number;
  /** Canonical sticking hand ('R' | 'L'). Never set on foot pieces (kick, hihat_pedal). */
  hand?: Hand;
  /** Optional grace-note hand for flams (e.g. 'L' grace into 'R' primary stroke). */
  graceHand?: Hand;
  /** Distinguishes authored pedagogical sticking from heuristic "Mãos Auto" suggestions. */
  stickingOrigin?: "explicit" | "auto";
};

/** Per-stem URLs or object URLs (+ drumless mix as backing). */
export type ScoreAudio = {
  drums: string | null;
  backing: string | null;
  bass?: string | null;
  other?: string | null;
  vocals?: string | null;
};

export type StemId = "drums" | "bass" | "other" | "vocals";

export type Score = {
  version: number;
  title: string;
  bpm: number;
  timeSignature: [number, number];
  audio: ScoreAudio;
  sections: Section[];
  notes: Note[];
};

export type Judgment = "perfect" | "good" | "poor" | "miss";

export type RuntimeNote = {
  id: number;
  /** Unique virtual instance identifier for unrolled loop notes (`"${sourceIdx}_cycle_${cycle}"`). */
  instanceId?: string;
  /** 0-based loop cycle index when spawned inside an unrolled section loop. */
  cycle?: number;
  piece: PieceId;
  absBar: number;
  t: number;
  beat: number;
  vel: number;
  hand?: Hand;
  graceHand?: Hand;
  autoHand?: Hand;
  hit: boolean;
  missed: boolean;
  /** Passed the window while the piece was off. Not a hit and not a miss. */
  ignored?: boolean;
  judgment: Judgment | null;
  _guided?: boolean;
};

export type Floater = {
  text: string;
  color: string;
  x: number;
  y: number;
  life: number;
  piece: PieceId;
};

export type VisualMode = "rockband" | "melodics" | "staff";
