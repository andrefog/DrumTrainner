import { describe, expect, it } from "vitest";
import { measuresPerRow, noteX, playheadBox } from "./geometry";

describe("sheet geometry", () => {
  it("fits fewer measures on a narrow screen", () => {
    expect(measuresPerRow(180)).toBe(1);
    expect(measuresPerRow(390)).toBe(1);
    expect(measuresPerRow(800)).toBe(4);
    expect(measuresPerRow(1280)).toBe(6);
  });

  it("walks the playhead through the current measure and down to the next system", () => {
    const start = playheadBox(0, 0, 4, 4);
    const later = playheadBox(0, 2, 4, 4);
    expect(later.x).toBeGreaterThan(start.x);
    expect(later.row).toBe(0);
    const nextSystem = playheadBox(4, 0, 4, 4);
    expect(nextSystem.row).toBe(1);
    expect(nextSystem.x).toBe(noteX(0, 4));
  });
});
