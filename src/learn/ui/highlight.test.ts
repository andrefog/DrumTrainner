import { describe, expect, it } from "vitest";
import type { Score } from "../../types/score";
import { glowingPieces } from "./highlight";

describe("pad glow", () => {
  it("lights the piece on the current beat and both pieces that land together", () => {
    const score = phrase();
    expect(glowingPieces(score, 0)).toEqual(["kick", "crash"]);
    expect(glowingPieces(score, 1)).toEqual(["snare"]);
    expect(glowingPieces(score, 0.5)).toEqual([]);
    expect(glowingPieces(score, 4)).toEqual(["snare"]);
  });

  it("ignores a beat that is not a number", () => {
    expect(glowingPieces(phrase(), Number.NaN)).toEqual([]);
  });
});

function phrase(): Score {
  return {
    version: 1,
    title: "Frase",
    bpm: 60,
    timeSignature: [4, 4],
    audio: { drums: null, backing: null },
    sections: [{ id: "s", name: "Frase", startBar: 0, barCount: 2, kind: "groove" }],
    notes: [
      { bar: 0, t: 0, piece: "kick" },
      { bar: 0, t: 0, piece: "crash" },
      { bar: 0, t: 1, piece: "snare" },
      { bar: 1, t: 0, piece: "snare" },
    ],
  };
}
