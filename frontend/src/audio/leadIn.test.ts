import { describe, expect, it } from "vitest";
import { AudioClock } from "./AudioClock";
import { LEAD_IN_SEC, skipIntroStartSec } from "./leadIn";

describe("skipIntroStartSec", () => {
  it("starts two seconds before a long intro", () => {
    expect(skipIntroStartSec(24, 0)).toBe(24 - LEAD_IN_SEC);
  });

  it("clamps a short intro to the start of the file", () => {
    expect(skipIntroStartSec(1.2, 0)).toBe(0);
  });

  it("stays at the start when the chart has no notes", () => {
    expect(skipIntroStartSec(null, 0.4)).toBe(0);
  });

  it("includes a positive offset so the note and the file stay aligned", () => {
    expect(skipIntroStartSec(10, 1.5)).toBe(9.5);
  });

  it("includes a negative offset and still clamps at zero", () => {
    expect(skipIntroStartSec(10, -3)).toBe(5);
    expect(skipIntroStartSec(1, -0.5)).toBe(0);
  });

  it("parks the clock on that file position", () => {
    const clock = new AudioClock();
    clock.bpm = 120;
    clock.setSongOffsetSec(1.5);
    const start = skipIntroStartSec(10, clock.songOffsetSec);
    clock.cueFilePosition(start);
    expect(clock.paused).toBe(true);
    expect(clock.playing).toBe(false);
    expect(clock.audioTimeForBeat(clock.pausedBeats)).toBeCloseTo(start, 5);
  });
});
