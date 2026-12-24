import type { Hand, Note, PieceId, Score } from "../types/score";
import { optimizeBiomechanicalSticking } from "./biomechanicalSticking";

export type StickingOrigin = "explicit" | "auto";

/** Pieces played with the feet — never receive R/L hand indications. */
export const FOOT_PIECES: ReadonlySet<string> = new Set<PieceId>(["kick", "hihat_pedal"]);

/**
 * Centralized locale map for hand sticking labels (ready for future i18n expansion).
 * - Universal percussion standard: R / L
 * - Portuguese (pt-BR / pt): D / E (Direita / Esquerda)
 * - English (en): R / L
 * - Spanish (es): D / I (Derecha / Izquierda)
 */
export const HAND_LABELS_BY_LOCALE: Readonly<Record<string, Readonly<Record<Hand, string>>>> = {
  "pt-BR": { R: "D", L: "E" },
  pt: { R: "D", L: "E" },
  en: { R: "R", L: "L" },
  es: { R: "D", L: "I" },
};

/** Fixed high-contrast color coding for Right vs Left hand (especially helpful in Kids mode). */
export const HAND_VISUAL_COLORS: Readonly<Record<Hand, { bg: string; border: string; text: string }>> = {
  R: { bg: "#2563EB", border: "#1D4ED8", text: "#FFFFFF" },
  L: { bg: "#DB2777", border: "#BE185D", text: "#FFFFFF" },
};

export type FormatHandOptions = {
  /** When true (default), always renders universal R / L notation. When false, uses locale labels (e.g. D / E in pt-BR). */
  useUniversalNotation?: boolean;
  /** BCP-47 locale tag (defaults to "pt-BR"). */
  locale?: string;
  /** Optional left-handed kit mirroring (swaps R <-> L at presentation time without mutating data). */
  leftHanded?: boolean;
};

export function isHand(value: unknown): value is Hand {
  return value === "R" || value === "L";
}

export function isFootPiece(piece: PieceId | string): boolean {
  return FOOT_PIECES.has(piece);
}

/**
 * Resolves the effective display hand after optional left-handed mirroring
 * without mutating source chart data.
 */
export function resolveDisplayHand(hand: Hand, leftHanded = false): Hand {
  if (!leftHanded) return hand;
  return hand === "R" ? "L" : "R";
}

/**
 * Formats a canonical hand ('R' | 'L') according to user notation preference and locale.
 */
export function formatHandLabel(hand: Hand, options: FormatHandOptions = {}): string {
  const effective = resolveDisplayHand(hand, options.leftHanded ?? false);
  if (options.useUniversalNotation !== false) return effective;
  const rawLocale = (options.locale ?? "pt-BR").trim();
  const baseLang = rawLocale.split("-")[0]?.toLowerCase() ?? "pt";
  const table =
    HAND_LABELS_BY_LOCALE[rawLocale] ??
    HAND_LABELS_BY_LOCALE[baseLang] ??
    HAND_LABELS_BY_LOCALE["pt-BR"];
  return table[effective];
}

/**
 * Formats a list of hands into a grouped sticking summary (e.g. "R L R R • L R L L").
 */
export function formatStickingSequence(
  hands: readonly (Hand | undefined)[],
  options: FormatHandOptions = {},
  groupSize = 4,
): string {
  const labels = hands
    .filter((h): h is Hand => h === "R" || h === "L")
    .map((h) => formatHandLabel(h, options));
  if (labels.length === 0) return "";
  if (groupSize <= 0 || labels.length <= groupSize) return labels.join(" ");
  const groups: string[] = [];
  for (let i = 0; i < labels.length; i += groupSize) {
    groups.push(labels.slice(i, i + groupSize).join(" "));
  }
  return groups.join(" • ");
}

/** Pure transition check: toast must fire ONLY when toggling Auto Sticking from OFF -> ON. */
export function shouldTriggerAutoStickingToast(previousEnabled: boolean, nextEnabled: boolean): boolean {
  return !previousEnabled && nextEnabled;
}

export const AUTO_STICKING_TOAST_MESSAGE =
  "As indicações de mãos são geradas automaticamente com base em regras e podem não estar 100% corretas.";

/** Returns true if the score/notes already carry explicit pedagogical sticking. */
export function hasExplicitSticking(notes: readonly { hand?: Hand; stickingOrigin?: StickingOrigin }[]): boolean {
  return notes.some((n) => n.hand != null && n.stickingOrigin !== "auto");
}

export type StickingNoteInput = {
  bar: number;
  t: number;
  piece: PieceId;
  vel?: number;
  hand?: Hand;
  graceHand?: Hand;
};

export type AnnotatedStickingNote<T extends StickingNoteInput> = T & {
  hand?: Hand;
  stickingOrigin?: StickingOrigin;
};

/**
 * Pure, deterministic sticking solver for imported songs ("Mãos Auto").
 * Powered by the global Viterbi biomechanical optimizer (`optimizeBiomechanicalSticking`):
 * - Never mutates input notes and NEVER overwrites notes that already have an explicit `hand`.
 * - Foot pieces (`kick`, `hihat_pedal`) never receive a hand indication (`undefined`).
 * - Globally optimizes arm travel velocity, arm crossing, repetition fatigue, and lead-hand ergonomics.
 */
export function inferAutoSticking<T extends StickingNoteInput>(
  notes: readonly T[],
  options: { bpm?: number; beatsPerBar?: number } = {},
): AnnotatedStickingNote<T>[] {
  if (notes.length === 0) return [];
  const bpm = options.bpm && options.bpm > 0 ? options.bpm : 120;
  const beatsPerBar = options.beatsPerBar && options.beatsPerBar > 0 ? options.beatsPerBar : 4;

  const solved = optimizeBiomechanicalSticking(notes, {
    bpm,
    beatsPerBar,
    preserveExplicit: true,
  });

  return solved.map((note, idx) => {
    const original = notes[idx];
    if (isFootPiece(note.piece)) {
      const copy: AnnotatedStickingNote<T> = { ...note };
      delete copy.hand;
      delete copy.graceHand;
      return copy;
    }
    if (original.hand != null) {
      return { ...note, hand: original.hand, stickingOrigin: "explicit" };
    }
    return { ...note, stickingOrigin: "auto" };
  });
}

/**
 * Returns a Score with auto-sticking applied when enabled (without mutating the input Score).
 */
export function resolveScoreSticking(score: Score, autoSticking: boolean): Score {
  if (!autoSticking) return score;
  const annotated = inferAutoSticking(score.notes, {
    bpm: score.bpm,
    beatsPerBar: score.timeSignature[0] || 4,
  });
  return {
    ...score,
    notes: annotated as Note[],
  };
}
