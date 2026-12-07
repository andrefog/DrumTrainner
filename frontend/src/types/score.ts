/** Shared JSON score contract (Phase 1–3). */

export type PieceId =
  | "kick"
  | "snare"
  | "hihat_closed"
  | "hihat_open"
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

export type Note = {
  bar: number;
  t: number;
  piece: PieceId;
  vel?: number;
};

/** Per-stem URLs from Demucs htdemucs (+ drumless mix as backing). */
export type ScoreAudio = {
  drums: string | null;
  backing: string | null;
  bass?: string | null;
  other?: string | null;
  vocals?: string | null;
};

export type StemId = "drums" | "bass" | "other" | "vocals";

export type ScoreMeta = {
  transcription?: "provisional" | string;
  transcriptionNotePtBr?: string;
};

export type Score = {
  version: number;
  title: string;
  bpm: number;
  timeSignature: [number, number];
  audio: ScoreAudio;
  sections: Section[];
  notes: Note[];
  /** Optional pipeline hints (e.g. provisional auto-transcription). */
  meta?: ScoreMeta;
};

export type Judgment = "perfect" | "early" | "late" | "miss";

export type RuntimeNote = {
  id: number;
  piece: PieceId;
  absBar: number;
  t: number;
  beat: number;
  vel: number;
  hit: boolean;
  missed: boolean;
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
