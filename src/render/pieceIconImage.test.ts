import { describe, expect, it } from "vitest";
import { drumPieceSvgMarkup, laneIconLayout, noteIconSize } from "./pieceIconImage";

describe("dock icon on the 2D lane", () => {
  it("reuses the DrumPieceIcon svg when a document is available", () => {
    const svg = drumPieceSvgMarkup("snare", "#ef4444");
    if (typeof document === "undefined") {
      expect(svg).toBe("");
      return;
    }
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain("#ef4444");
  });

  it("keeps the icon in the gutter, short of the hit line", () => {
    const wide = laneIconLayout(140, 64);
    expect(wide.size).toBeLessThanOrEqual(56);
    expect(wide.cx + wide.size / 2).toBeLessThan(140);
    const tight = laneIconLayout(36, 80);
    expect(tight.cx + tight.size / 2).toBeLessThanOrEqual(36 - 6);
  });

  it("keeps a traveling note icon inside its lane", () => {
    expect(noteIconSize(40, 36, 32)).toBe(32);
    expect(noteIconSize(48, 22, 40)).toBe(22);
  });
});
