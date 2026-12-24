import { ALESIS_NITRO_PRO_XL, GM_COMPAT_NOTES, type MidiStorage } from "./midiMap";
import { PIECES, PIECE_ORDER } from "../pieces/mapping";
import type { PieceId } from "../types/score";

export const BINDING_STORAGE_KEY = "drumtrainner.bindings.v1";

export type InputKind = "keyboard" | "gamepad" | "midi";

export type Binding =
  | { kind: "keyboard"; code: string }
  | { kind: "gamepad"; button: number }
  | { kind: "midi"; note: number };

export type BindingBook = Record<PieceId, Binding[]>;

export function emptyBook(): BindingBook {
  const book = {} as BindingBook;
  for (const id of PIECE_ORDER) book[id] = [];
  return book;
}

export function bindingKey(binding: Binding): string {
  if (binding.kind === "keyboard") return `k:${binding.code}`;
  if (binding.kind === "gamepad") return `g:${binding.button}`;
  return `m:${binding.note}`;
}

export function codeForKey(key: string): string | null {
  const lower = key.toLowerCase();
  if (lower === " " || lower === "space") return "Space";
  if (/^[a-z]$/.test(lower)) return `Key${lower.toUpperCase()}`;
  if (/^[0-9]$/.test(lower)) return `Digit${lower}`;
  return null;
}

export function keyLabel(code: string): string {
  if (code === "Space") return "Espaço";
  if (code.startsWith("Key") && code.length === 4) return code.slice(3);
  if (code.startsWith("Digit") && code.length === 6) return code.slice(5);
  return code;
}

export function bindingLabel(binding: Binding): string {
  if (binding.kind === "keyboard") return keyLabel(binding.code);
  if (binding.kind === "gamepad") return `Botão ${binding.button + 1}`;
  return `Nota ${binding.note}`;
}

export function isBinding(value: unknown): value is Binding {
  if (!value || typeof value !== "object") return false;
  const kind = (value as { kind?: unknown }).kind;
  if (kind === "keyboard") {
    const code = (value as { code?: unknown }).code;
    return typeof code === "string" && code.length > 0 && code.length < 32 && code !== "Escape";
  }
  if (kind === "gamepad") {
    const button = (value as { button?: unknown }).button;
    return typeof button === "number" && Number.isInteger(button) && button >= 0 && button < 32;
  }
  if (kind === "midi") {
    const note = (value as { note?: unknown }).note;
    return typeof note === "number" && Number.isInteger(note) && note >= 0 && note <= 127;
  }
  return false;
}

export function defaultBook(): BindingBook {
  const book = emptyBook();
  for (const id of PIECE_ORDER) {
    const seen = new Set<string>();
    for (const key of PIECES[id].keys) {
      const code = codeForKey(key);
      if (!code || seen.has(`k:${code}`)) continue;
      seen.add(`k:${code}`);
      book[id].push({ kind: "keyboard", code });
    }
    for (const note of [...ALESIS_NITRO_PRO_XL[id], ...GM_COMPAT_NOTES[id]]) {
      if (seen.has(`m:${note}`)) continue;
      seen.add(`m:${note}`);
      book[id].push({ kind: "midi", note });
    }
  }
  return book;
}

function cloneBook(book: BindingBook): BindingBook {
  const next = emptyBook();
  for (const id of PIECE_ORDER) next[id] = book[id].map((binding) => ({ ...binding }));
  return next;
}

/** One physical control belongs to one piece. Adding it again moves it. */
export function addBinding(book: BindingBook, piece: PieceId, binding: Binding): BindingBook {
  if (!PIECE_ORDER.includes(piece) || !isBinding(binding)) return book;
  const key = bindingKey(binding);
  const next = cloneBook(book);
  for (const id of PIECE_ORDER) next[id] = next[id].filter((item) => bindingKey(item) !== key);
  next[piece] = [...next[piece], binding];
  return next;
}

export function removeBinding(book: BindingBook, piece: PieceId, index: number): BindingBook {
  if (!PIECE_ORDER.includes(piece) || index < 0 || index >= book[piece].length) return book;
  const next = cloneBook(book);
  next[piece] = next[piece].filter((_, item) => item !== index);
  return next;
}

export function pieceForBinding(book: BindingBook, binding: Binding): PieceId | null {
  if (!isBinding(binding)) return null;
  const key = bindingKey(binding);
  for (const id of PIECE_ORDER) {
    if (book[id].some((item) => bindingKey(item) === key)) return id;
  }
  return null;
}

/** Pad labels follow the last device the player actually used. MIDI shows nothing. */
export function hintForPiece(book: BindingBook, piece: PieceId, last: InputKind | null): string {
  if (last !== "keyboard" && last !== "gamepad") return "";
  return book[piece]
    .filter((item) => item.kind === last)
    .map(bindingLabel)
    .join(" · ");
}

export function bookFromLegacy(learned: readonly { note: number; piece: PieceId }[]): BindingBook {
  let book = defaultBook();
  for (const item of learned) book = addBinding(book, item.piece, { kind: "midi", note: item.note });
  return book;
}

export function parseBook(raw: string | null): BindingBook | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { bindings?: unknown };
    if (!parsed || typeof parsed !== "object" || !parsed.bindings || typeof parsed.bindings !== "object") return null;
    const book = emptyBook();
    const source = parsed.bindings as Record<string, unknown>;
    for (const id of PIECE_ORDER) {
      const list = source[id];
      if (!Array.isArray(list)) continue;
      for (const entry of list) {
        if (!isBinding(entry)) continue;
        book[id].push(entry);
      }
    }
    return book;
  } catch {
    return null;
  }
}

export function serializeBook(book: BindingBook): string {
  const bindings: BindingBook = emptyBook();
  for (const id of PIECE_ORDER) bindings[id] = book[id].map((binding) => ({ ...binding }));
  return JSON.stringify({ bindings });
}

export class BindingStore {
  book: BindingBook;
  readonly saved: boolean;

  constructor(private storage: MidiStorage) {
    const raw = storage.getItem(BINDING_STORAGE_KEY);
    const parsed = parseBook(raw);
    this.saved = parsed != null;
    this.book = parsed ?? defaultBook();
  }

  pieceFor(binding: Binding): PieceId | null {
    return pieceForBinding(this.book, binding);
  }

  add(piece: PieceId, binding: Binding) {
    const next = addBinding(this.book, piece, binding);
    if (next === this.book) return;
    this.book = next;
    this.persist();
  }

  remove(piece: PieceId, index: number) {
    const next = removeBinding(this.book, piece, index);
    if (next === this.book) return;
    this.book = next;
    this.persist();
  }

  reset() {
    this.book = defaultBook();
    this.persist();
  }

  replace(book: BindingBook) {
    this.book = book;
    this.persist();
  }

  private persist() {
    this.storage.setItem(BINDING_STORAGE_KEY, serializeBook(this.book));
  }
}
