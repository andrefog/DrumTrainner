import { describe, expect, it } from "vitest";
import {
  activeLoopSpan,
  clearLoop,
  emptyLoop,
  formatClock,
  positionInPattern,
  toggleLoop,
  withMark,
} from "./loop";
import { countInBeatDurationSec } from "./countIn";
import { isPieceEnabled, matchingPreset, piecesForPreset, togglePiece } from "./pieces";
import { SPEED_PRESETS, clampSpeed, effectiveBpm } from "./speed";

describe("A–B loop", () => {
  it("marks, swaps, arms, and clears a section", () => {
    let marks = withMark(emptyLoop(), "a", 12.2);
    marks = withMark(marks, "b", 8);
    expect(marks.aSec).toBe(12.2);
    expect(marks.bSec).toBe(8);
    expect(activeLoopSpan(marks)).toBeNull();

    const armed = toggleLoop(marks);
    expect(armed.error).toBeNull();
    expect(activeLoopSpan(armed.marks)).toEqual({ a: 8, b: 12.2 });

    const off = toggleLoop(armed.marks);
    expect(off.marks.enabled).toBe(false);
    expect(activeLoopSpan(off.marks)).toBeNull();
    expect(clearLoop()).toEqual(emptyLoop());
  });

  it("refuses a span shorter than a quarter second", () => {
    const marks = withMark(withMark(emptyLoop(), "a", 1), "b", 1.1);
    const armed = toggleLoop(marks);
    expect(armed.error).toMatch(/0,25/);
    expect(armed.marks.enabled).toBe(false);
  });

  it("wraps the playhead inside the pattern for presets and keeps file time for a chart", () => {
    expect(positionInPattern(27.2, 19.2, false)).toBeCloseTo(8, 5);
    expect(positionInPattern(4, 19.2, false)).toBeCloseTo(4, 5);
    expect(positionInPattern(27.2, 19.2, true)).toBeCloseTo(27.2, 5);
    expect(formatClock(65.43)).toBe("1:05.4");
  });
});

describe("count-in", () => {
  it("slows the stick click when the felt tempo drops", () => {
    expect(countInBeatDurationSec(120, 1)).toBeCloseTo(0.5, 5);
    expect(countInBeatDurationSec(120, 0.5)).toBeCloseTo(1, 5);
  });
});

describe("playback speed", () => {
  it("accepts unrestricted positive rates and computes the felt BPM", () => {
    expect(SPEED_PRESETS).toEqual([0.5, 0.65, 0.75, 0.85, 1]);
    expect(clampSpeed(0.1)).toBe(0.1);
    expect(clampSpeed(1.4)).toBe(1.4);
    expect(clampSpeed(0.753)).toBe(0.753);
    expect(clampSpeed(0)).toBe(1);
    expect(clampSpeed(-2)).toBe(1);
    expect(clampSpeed(Number.NaN)).toBe(1);
    expect(effectiveBpm(100, 0.75)).toBeCloseTo(75, 5);
    expect(effectiveBpm(100, 2)).toBeCloseTo(200, 5);
  });
});

describe("beginner piece filter", () => {
  it("offers the kit presets and ignores disabled pieces", () => {
    expect(piecesForPreset("full")).toHaveLength(10);
    const kickSnare = piecesForPreset("kick-snare");
    expect(kickSnare).toEqual(["kick", "snare"]);
    expect(isPieceEnabled(kickSnare, "crash")).toBe(false);
    expect(isPieceEnabled(kickSnare, "kick")).toBe(true);

    const hats = piecesForPreset("kick-hat");
    expect(hats).toEqual(["kick", "snare", "hihat_closed", "hihat_open", "hihat_pedal"]);
    expect(matchingPreset(hats)).toBe("kick-hat");

    const custom = togglePiece(kickSnare, "crash");
    expect(custom).toEqual(["kick", "snare", "crash"]);
    expect(matchingPreset(custom)).toBe("custom");
    expect(togglePiece(custom, "kick")).toEqual(["snare", "crash"]);

    const chart = [{ piece: "crash" as const }, { piece: "kick" as const }, { piece: "snare" as const }];
    expect(chart.filter((note) => isPieceEnabled(kickSnare, note.piece)).map((note) => note.piece)).toEqual([
      "kick",
      "snare",
    ]);
  });
});
