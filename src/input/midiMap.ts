import type { PieceId } from "../types/score";

/**
 * Alesis Nitro Pro XL factory notes (Nitro module GM layout).
 * Snare rim, hi-hat pedal, tom rims, crash edge, crash 2, and ride bell/edge
 * share the chart lanes. Those are every pad and zone on the XL.
 */
export const ALESIS_NITRO_PRO_XL: Record<PieceId, readonly number[]> = {
  kick: [36],
  snare: [38, 40],
  hihat_closed: [42],
  hihat_open: [46],
  hihat_pedal: [44],
  tom_high: [48, 50],
  tom_mid: [45, 47],
  tom_floor: [43, 58],
  crash: [49, 55, 57],
  ride: [51, 53, 59],
};

/** GM notes the Nitro preset does not claim, so other kits still map. */
export const GM_COMPAT_NOTES: Record<PieceId, readonly number[]> = {
  kick: [35],
  snare: [37],
  hihat_closed: [22, 23],
  hihat_open: [26, 21],
  hihat_pedal: [],
  tom_high: [],
  tom_mid: [],
  tom_floor: [41],
  crash: [52],
  ride: [],
};

export const MIDI_MAP_STORAGE_KEY = "drumtrainner.midiMap.v1";

export type MidiBinding = { note: number; piece: PieceId };

export type MidiStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

const PIECE_IDS = new Set<PieceId>(Object.keys(ALESIS_NITRO_PRO_XL) as PieceId[]);

export function buildNoteMap(learned: readonly MidiBinding[]): Map<number, PieceId> {
  const map = new Map<number, PieceId>();
  for (const piece of Object.keys(GM_COMPAT_NOTES) as PieceId[]) {
    for (const note of GM_COMPAT_NOTES[piece]) map.set(note, piece);
  }
  for (const piece of Object.keys(ALESIS_NITRO_PRO_XL) as PieceId[]) {
    for (const note of ALESIS_NITRO_PRO_XL[piece]) map.set(note, piece);
  }
  for (const binding of learned) {
    if (!isMidiNote(binding.note) || !PIECE_IDS.has(binding.piece)) continue;
    map.set(binding.note, binding.piece);
  }
  return map;
}

export function notesForPiece(map: ReadonlyMap<number, PieceId>, piece: PieceId): number[] {
  const notes: number[] = [];
  for (const [note, owner] of map) {
    if (owner === piece) notes.push(note);
  }
  notes.sort((a, b) => a - b);
  return notes;
}

export function learnNote(learned: readonly MidiBinding[], piece: PieceId, note: number): MidiBinding[] {
  if (!isMidiNote(note) || !PIECE_IDS.has(piece)) return learned.slice();
  return [...learned.filter((binding) => binding.note !== note), { note, piece }];
}

export function parseLearned(raw: string | null): MidiBinding[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as { learned?: unknown };
    if (!parsed || !Array.isArray(parsed.learned)) return [];
    const bindings: MidiBinding[] = [];
    for (const entry of parsed.learned) {
      if (!entry || typeof entry !== "object") continue;
      const note = (entry as { note?: unknown }).note;
      const piece = (entry as { piece?: unknown }).piece;
      if (typeof note !== "number" || typeof piece !== "string") continue;
      if (!isMidiNote(note) || !PIECE_IDS.has(piece as PieceId)) continue;
      bindings.push({ note, piece: piece as PieceId });
    }
    return collapse(bindings);
  } catch {
    return [];
  }
}

function collapse(bindings: MidiBinding[]): MidiBinding[] {
  const byNote = new Map<number, PieceId>();
  for (const binding of bindings) byNote.set(binding.note, binding.piece);
  return [...byNote.entries()].map(([note, piece]) => ({ note, piece }));
}

function isMidiNote(note: number): boolean {
  return Number.isInteger(note) && note >= 0 && note <= 127;
}

export class PadMap {
  learned: MidiBinding[] = [];

  constructor(private storage: MidiStorage) {}

  load() {
    this.learned = parseLearned(this.storage.getItem(MIDI_MAP_STORAGE_KEY));
  }

  pieceFor(note: number): PieceId | undefined {
    return buildNoteMap(this.learned).get(note);
  }

  notesFor(piece: PieceId): number[] {
    return notesForPiece(buildNoteMap(this.learned), piece);
  }

  learn(piece: PieceId, note: number) {
    const next = learnNote(this.learned, piece, note);
    if (next === this.learned) return;
    this.learned = next;
    this.persist();
  }

  reset() {
    this.learned = [];
    this.persist();
  }

  private persist() {
    this.storage.setItem(
      MIDI_MAP_STORAGE_KEY,
      JSON.stringify({ preset: "alesis-nitro-pro-xl", learned: this.learned }),
    );
  }
}

export const browserMidiStorage: MidiStorage = {
  getItem(key) {
    try {
      return globalThis.localStorage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  },
  setItem(key, value) {
    try {
      globalThis.localStorage?.setItem(key, value);
    } catch {
      /* private mode */
    }
  },
  removeItem(key) {
    try {
      globalThis.localStorage?.removeItem(key);
    } catch {
      /* private mode */
    }
  },
};

export type MidiStatus = "unsupported" | "denied" | "error" | "disconnected" | "available" | "connected";

export function midiStatusLabel(status: MidiStatus): string {
  switch (status) {
    case "connected":
      return "Conectado";
    case "available":
      return "Disponível";
    case "denied":
      return "Permissão negada";
    case "error":
      return "Erro ao conectar MIDI";
    case "unsupported":
      return "Web MIDI indisponível";
    default:
      return "Desconectado";
  }
}
