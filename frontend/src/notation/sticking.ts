import type { Hand, Note, PieceId, Score } from "../types/score";

export type StickingOrigin = "explicit" | "auto";

/** Pieces played with the feet — never receive R/L hand indications. */
export const FOOT_PIECES: ReadonlySet<string> = new Set<PieceId>(["kick", "hihat_pedal"]);

/** Cymbal pieces typically led by the right hand in standard grooves. */
const CYMBAL_PIECES: ReadonlySet<string> = new Set<PieceId>([
  "hihat_closed",
  "hihat_open",
  "ride",
  "crash",
]);

/** Drum pieces played with hands (snare and toms). */
const HAND_DRUM_PIECES: ReadonlySet<string> = new Set<PieceId>([
  "snare",
  "tom_high",
  "tom_mid",
  "tom_floor",
]);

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

const CHORD_EPS_BEATS = 0.04;

/**
 * Pure, deterministic sticking heuristic for imported songs ("Mãos Auto").
 *
 * Rules:
 * - Never mutates input notes and NEVER overwrites notes that already have an explicit `hand`.
 * - Foot pieces (`kick`, `hihat_pedal`) never receive a hand indication (`undefined`).
 * - Simultaneous cymbal + snare: cymbal -> R, snare -> L.
 * - Continuous hi-hat / ride riding -> R; fast consecutive 16th-note runs on the same cymbal pad
 *   alternate R L R L starting on R at strong beats / phrase start.
 * - Fast snare runs or tom fills alternate R L R L starting on R at phrase start / strong beat.
 * - Crash -> R (or L if immediately preceded by an ultra-fast R hit leaving too little return time).
 */
export function inferAutoSticking<T extends StickingNoteInput>(
  notes: readonly T[],
  options: { bpm?: number; beatsPerBar?: number } = {},
): AnnotatedStickingNote<T>[] {
  if (notes.length === 0) return [];
  const bpm = options.bpm && options.bpm > 0 ? options.bpm : 120;
  const beatsPerBar = options.beatsPerBar && options.beatsPerBar > 0 ? options.beatsPerBar : 4;
  const secPerBeat = 60 / bpm;

  // Preserve original array order while running chronology-aware inference via sorted index view.
  const result: AnnotatedStickingNote<T>[] = notes.map((note) => {
    if (isFootPiece(note.piece)) {
      const copy: AnnotatedStickingNote<T> = { ...note };
      delete copy.hand;
      delete copy.graceHand;
      return copy;
    }
    if (note.hand != null) {
      return { ...note, stickingOrigin: "explicit" };
    }
    return { ...note };
  });

  const absBeatOf = (n: StickingNoteInput) => n.bar * beatsPerBar + n.t;
  const handIndices = result
    .map((note, idx) => ({ note, idx, absBeat: absBeatOf(note) }))
    .filter((entry) => !isFootPiece(entry.note.piece))
    .sort((a, b) => a.absBeat - b.absBeat || a.idx - b.idx);

  // Group into simultaneous chord slices (within CHORD_EPS_BEATS)
  type Slice = { absBeat: number; entries: typeof handIndices };
  const slices: Slice[] = [];
  for (const entry of handIndices) {
    const prev = slices[slices.length - 1];
    if (prev && entry.absBeat - prev.absBeat <= CHORD_EPS_BEATS) {
      prev.entries.push(entry);
    } else {
      slices.push({ absBeat: entry.absBeat, entries: [entry] });
    }
  }

  // Track last stroke context for runs and crash comfort
  let lastHand: Hand | null = null;
  let lastPiece: PieceId | null = null;
  let lastBeat = -999;

  const isFastCymbalGap = (gapBeats: number) =>
    gapBeats <= 0.3 && gapBeats * secPerBeat <= 0.22;
  const isFastFillGap = (gapBeats: number, prevPiece: PieceId | null, nextPiece: PieceId) => {
    if (gapBeats <= 0.55) return true;
    const isTomMove =
      prevPiece != null &&
      HAND_DRUM_PIECES.has(prevPiece) &&
      HAND_DRUM_PIECES.has(nextPiece) &&
      (prevPiece !== "snare" || nextPiece !== "snare");
    return isTomMove && gapBeats <= 1.05;
  };
  const isStrongBeat = (absBeat: number) => {
    const inBar = ((absBeat % beatsPerBar) + beatsPerBar) % beatsPerBar;
    return Math.abs(inBar - Math.round(inBar)) <= 0.04;
  };

  for (let sIdx = 0; sIdx < slices.length; sIdx++) {
    const slice = slices[sIdx];
    const nextSlice = slices[sIdx + 1];
    const gapFromPrev = slice.absBeat - lastBeat;
    const gapToNext = nextSlice ? nextSlice.absBeat - slice.absBeat : 999;

    // 1. Multi-hand simultaneous chord (e.g. Cymbal + Snare, or 2 toms)
    if (slice.entries.length >= 2) {
      const cymbalEntry = slice.entries.find((e) => CYMBAL_PIECES.has(e.note.piece));
      const snareEntry = slice.entries.find((e) => e.note.piece === "snare");

      if (cymbalEntry && snareEntry) {
        assignIfEmpty(result, cymbalEntry.idx, "R");
        assignIfEmpty(result, snareEntry.idx, "L");
        // Assign any extra simultaneous hand drum if present
        for (const extra of slice.entries) {
          if (extra.idx === cymbalEntry.idx || extra.idx === snareEntry.idx) continue;
          assignIfEmpty(result, extra.idx, CYMBAL_PIECES.has(extra.note.piece) ? "R" : "L");
        }
        lastHand = "R";
        lastPiece = cymbalEntry.note.piece;
        lastBeat = slice.absBeat;
        continue;
      }

      // Simultaneous non-snare chord (e.g., tom + crash or double-stop on toms): upper/right-side piece -> R, lower/left -> L
      slice.entries.forEach((entry, order) => {
        assignIfEmpty(result, entry.idx, order === 0 ? "R" : "L");
      });
      lastHand = "R";
      lastPiece = slice.entries[0].note.piece;
      lastBeat = slice.absBeat;
      continue;
    }

    // 2. Single hand note at this instant
    const entry = slice.entries[0];
    const piece = entry.note.piece;

    // If the note already has an explicit hand, respect it and advance tracking
    if (result[entry.idx].hand != null) {
      lastHand = result[entry.idx].hand ?? lastHand;
      lastPiece = piece;
      lastBeat = slice.absBeat;
      continue;
    }

    // Crash rule: default R, or L if immediately after an ultra-fast R hit on another pad
    if (piece === "crash") {
      const prevPad: PieceId | null = lastPiece;
      const ultraFastFromOtherPad: boolean =
        lastHand === "R" &&
        prevPad !== null &&
        prevPad !== "crash" &&
        gapFromPrev <= 0.28 &&
        gapFromPrev * secPerBeat <= 0.16;
      const chosen: Hand = ultraFastFromOtherPad ? "L" : "R";
      assignIfEmpty(result, entry.idx, chosen);
      lastHand = chosen;
      lastPiece = piece;
      lastBeat = slice.absBeat;
      continue;
    }

    // Hi-hat / Ride continuous riding vs fast 16th-note two-handed runs
    if (piece === "hihat_closed" || piece === "hihat_open" || piece === "ride") {
      const samePadPrev = lastPiece === piece || (lastPiece === "hihat_closed" && piece === "hihat_open") || (lastPiece === "hihat_open" && piece === "hihat_closed");
      const nextIsSamePad =
        nextSlice != null &&
        nextSlice.entries.length === 1 &&
        (nextSlice.entries[0].note.piece === piece ||
          (nextSlice.entries[0].note.piece === "hihat_closed" && piece === "hihat_open") ||
          (nextSlice.entries[0].note.piece === "hihat_open" && piece === "hihat_closed"));

      const inFastRunFromPrev = samePadPrev && isFastCymbalGap(gapFromPrev);
      const startsFastRun = !inFastRunFromPrev && nextIsSamePad && isFastCymbalGap(gapToNext);

      let chosen: Hand = "R";
      if (inFastRunFromPrev) {
        chosen = lastHand === "R" ? "L" : "R";
      } else if (startsFastRun) {
        chosen = "R";
      } else {
        chosen = "R";
      }
      assignIfEmpty(result, entry.idx, chosen);
      lastHand = chosen;
      lastPiece = piece;
      lastBeat = slice.absBeat;
      continue;
    }

    // Snare & Toms: fast snare runs and tom fills alternate R L R L starting on R
    if (HAND_DRUM_PIECES.has(piece)) {
      const prevWasHandDrum = lastPiece != null && HAND_DRUM_PIECES.has(lastPiece);
      const nextIsHandDrum =
        nextSlice != null &&
        nextSlice.entries.some((e) => HAND_DRUM_PIECES.has(e.note.piece));

      const continuingRun = prevWasHandDrum && isFastFillGap(gapFromPrev, lastPiece, piece);
      const startingRun =
        !continuingRun &&
        nextIsHandDrum &&
        isFastFillGap(gapToNext, piece, nextSlice!.entries[0].note.piece);

      let chosen: Hand;
      if (continuingRun) {
        chosen = lastHand === "R" ? "L" : "R";
      } else if (startingRun) {
        chosen = "R";
      } else if (piece === "snare") {
        // Standalone snare inside a groove context (backbeat 2 & 4) -> L, unless it's a solo snare downbeat phrase
        const hasCymbalNearby =
          (lastPiece != null && CYMBAL_PIECES.has(lastPiece) && gapFromPrev <= 1.2) ||
          (nextSlice != null && nextSlice.entries.some((e) => CYMBAL_PIECES.has(e.note.piece)) && gapToNext <= 1.2);
        chosen = hasCymbalNearby ? "L" : isStrongBeat(slice.absBeat) ? "R" : "L";
      } else {
        // Isolated tom hit starts with R
        chosen = "R";
      }

      assignIfEmpty(result, entry.idx, chosen);
      lastHand = chosen;
      lastPiece = piece;
      lastBeat = slice.absBeat;
      continue;
    }

    // Fallback for any unexpected hand piece
    const fallback: Hand = lastHand === "R" && gapFromPrev <= 0.5 ? "L" : "R";
    assignIfEmpty(result, entry.idx, fallback);
    lastHand = fallback;
    lastPiece = piece;
    lastBeat = slice.absBeat;
  }

  return result;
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

function assignIfEmpty<T extends StickingNoteInput>(
  list: AnnotatedStickingNote<T>[],
  index: number,
  hand: Hand,
) {
  if (list[index].hand == null && !isFootPiece(list[index].piece)) {
    list[index].hand = hand;
    list[index].stickingOrigin = "auto";
  }
}
