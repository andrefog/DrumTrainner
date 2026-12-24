import { describe, expect, it } from "vitest";
import type { MidiStorage } from "./midiMap";
import {
  BindingStore,
  addBinding,
  defaultBook,
  hintForPiece,
  pieceForBinding,
  removeBinding,
} from "./bindings";

function memory(): MidiStorage {
  const box = new Map<string, string>();
  return {
    getItem: (key) => box.get(key) ?? null,
    setItem: (key, value) => {
      box.set(key, value);
    },
    removeItem: (key) => {
      box.delete(key);
    },
  };
}

describe("input bindings", () => {
  it("starts from the generic GM map and the keyboard", () => {
    const book = defaultBook();
    expect(pieceForBinding(book, { kind: "midi", note: 36 })).toBe("kick");
    expect(pieceForBinding(book, { kind: "midi", note: 38 })).toBe("snare");
    expect(pieceForBinding(book, { kind: "keyboard", code: "Space" })).toBe("kick");
    expect(pieceForBinding(book, { kind: "keyboard", code: "KeyF" })).toBe("snare");
  });

  it("keeps several controls on one piece and moves a control that was taken", () => {
    let book = defaultBook();
    book = addBinding(book, "snare", { kind: "gamepad", button: 0 });
    book = addBinding(book, "snare", { kind: "keyboard", code: "KeyA" });
    expect(pieceForBinding(book, { kind: "gamepad", button: 0 })).toBe("snare");
    expect(pieceForBinding(book, { kind: "keyboard", code: "KeyA" })).toBe("snare");
    expect(pieceForBinding(book, { kind: "keyboard", code: "KeyF" })).toBe("snare");
    book = addBinding(book, "kick", { kind: "gamepad", button: 0 });
    expect(pieceForBinding(book, { kind: "gamepad", button: 0 })).toBe("kick");
    expect(book.snare.some((item) => item.kind === "gamepad")).toBe(false);
  });

  it("shows only the last device, and nothing after a MIDI hit", () => {
    let book = defaultBook();
    book = addBinding(book, "kick", { kind: "gamepad", button: 2 });
    expect(hintForPiece(book, "kick", "keyboard")).toBe("Espaço");
    expect(hintForPiece(book, "kick", "gamepad")).toBe("Botão 3");
    expect(hintForPiece(book, "kick", "midi")).toBe("");
    expect(hintForPiece(book, "kick", null)).toBe("");
    const withoutSpace = removeBinding(book, "kick", book.kick.findIndex((item) => item.kind === "keyboard"));
    expect(hintForPiece(withoutSpace, "kick", "keyboard")).toBe("");
  });

  it("restores the generic map", () => {
    const store = new BindingStore(memory());
    store.add("ride", { kind: "gamepad", button: 4 });
    store.reset();
    expect(store.pieceFor({ kind: "gamepad", button: 4 })).toBeNull();
    expect(store.pieceFor({ kind: "midi", note: 51 })).toBe("ride");
  });
});
