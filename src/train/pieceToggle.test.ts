import { describe, expect, it } from "vitest";
import { PIECE_ORDER } from "../pieces/mapping";
import { pieceToggleCue, rememberHeldPieces } from "./pieceToggle";

describe("piece toggle cue", () => {
  it("previews the one piece that turned on", () => {
    expect(pieceToggleCue(["kick"], ["kick", "snare"])).toEqual({ kind: "preview", piece: "snare" });
  });

  it("clicks when the one piece turns off", () => {
    expect(pieceToggleCue(["kick", "snare"], ["kick"])).toEqual({ kind: "mute", piece: "snare" });
  });

  it("stays quiet when several pieces change at once", () => {
    expect(pieceToggleCue(["kick"], [...PIECE_ORDER])).toBeNull();
    expect(pieceToggleCue([...PIECE_ORDER], [])).toBeNull();
    expect(pieceToggleCue(["kick", "snare"], ["snare", "crash"])).toBeNull();
  });

  it("remembers a piece the drummer turned off and forgets it when it comes back", () => {
    const held = new Set<"kick" | "snare">();
    rememberHeldPieces(held, ["kick", "snare"], ["kick"]);
    expect(held.has("snare")).toBe(true);
    rememberHeldPieces(held, ["kick"], ["kick", "snare"]);
    expect(held.has("snare")).toBe(false);
  });
});
