import { describe, expect, it } from "vitest";
import type { RuntimeNote } from "../types/score";
import { closestUnhit, collectOverdue, indexNotesByBar, lowerBoundBeat } from "./noteLookup";

function note(id: number, beat: number, piece = "snare"): RuntimeNote {
  return {
    id,
    piece: piece as RuntimeNote["piece"],
    absBar: 0,
    t: beat,
    beat,
    vel: 100,
    hit: false,
    missed: false,
    judgment: null,
  };
}

describe("chart note lookup", () => {
  it("groups chart notes by bar without mixing later bars in", () => {
    const bars = indexNotesByBar([
      { bar: 0, t: 0, piece: "kick" },
      { bar: 3, t: 1, piece: "snare" },
      { bar: 0, t: 2, piece: "snare" },
    ]);
    expect(bars.get(0)?.map((item) => item.piece)).toEqual(["kick", "snare"]);
    expect(bars.get(3)?.map((item) => item.t)).toEqual([1]);
    expect(bars.get(1)).toBeUndefined();
  });

  it("binary-searches a beat-sorted list", () => {
    const beats = [{ beat: 0 }, { beat: 1 }, { beat: 1 }, { beat: 4 }];
    expect(lowerBoundBeat(beats, -1)).toBe(0);
    expect(lowerBoundBeat(beats, 1)).toBe(1);
    expect(lowerBoundBeat(beats, 1.5)).toBe(3);
    expect(lowerBoundBeat(beats, 9)).toBe(4);
  });

  it("picks the closest unhit note and keeps the earlier spawn on a tie", () => {
    const early = note(1, 1);
    const late = note(2, 3);
    const sorted = [early, late];
    expect(closestUnhit(sorted, "snare", 2, 1)).toBe(early);
    expect(closestUnhit(sorted, "snare", 2.6, 1)).toBe(late);
    expect(closestUnhit(sorted, "kick", 2, 2)).toBeNull();
    early.hit = true;
    expect(closestUnhit(sorted, "snare", 1, 0.2)).toBeNull();
  });

  it("marks only notes whose time is before the miss deadline, in spawn order", () => {
    const first = note(4, 0, "kick");
    const second = note(2, 1, "snare");
    const future = note(3, 5, "snare");
    const sorted = [first, second, future];
    const timeAt = (beat: number) => beat;
    const due = collectOverdue(sorted, 1.5, timeAt);
    expect(due).toEqual([second, first]);
    expect(collectOverdue(sorted, 0, timeAt)).toEqual([]);
    first.missed = true;
    expect(collectOverdue(sorted, 1.5, timeAt)).toEqual([second]);
  });
});
