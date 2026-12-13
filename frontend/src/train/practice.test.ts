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
import { countInBeatDurationSec, countInClickTimes, countInDownbeat, countInVisualBeat } from "./countIn";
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
  it("spaces four clicks on the felt beat and shows 1 through 4", () => {
    expect(countInBeatDurationSec(120, 1)).toBeCloseTo(0.5, 5);
    expect(countInBeatDurationSec(120, 0.5)).toBeCloseTo(1, 5);
    const start = 10;
    expect(countInClickTimes(start, 0.5)).toEqual([10, 10.5, 11, 11.5]);
    expect(countInDownbeat(start, 0.5)).toBe(12);
    expect(countInVisualBeat(start + 0.01, start, 0.5)).toBe(1);
    expect(countInVisualBeat(start + 0.5, start, 0.5)).toBe(2);
    expect(countInVisualBeat(start + 1.2, start, 0.5)).toBe(3);
    expect(countInVisualBeat(start + 1.99, start, 0.5)).toBe(4);
    expect(countInVisualBeat(start + 2, start, 0.5)).toBeNull();
  });
});

describe("playback speed", () => {
  it("clamps to 50–100% and slows the felt BPM", () => {
    expect(SPEED_PRESETS).toEqual([0.5, 0.65, 0.75, 0.85, 1]);
    expect(clampSpeed(0.1)).toBe(0.5);
    expect(clampSpeed(1.4)).toBe(1);
    expect(clampSpeed(0.753)).toBe(0.753);
    expect(clampSpeed(Number.NaN)).toBe(1);
    expect(effectiveBpm(100, 0.75)).toBeCloseTo(75, 5);
  });
});

describe("beginner piece filter", () => {
  it("offers the kit presets and ignores disabled pieces", () => {
    expect(piecesForPreset("full")).toHaveLength(9);
    const kickSnare = piecesForPreset("kick-snare");
    expect(kickSnare).toEqual(["kick", "snare"]);
    expect(isPieceEnabled(kickSnare, "crash")).toBe(false);
    expect(isPieceEnabled(kickSnare, "kick")).toBe(true);

    const hats = piecesForPreset("kick-hat");
    expect(hats).toEqual(["kick", "snare", "hihat_closed", "hihat_open"]);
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
