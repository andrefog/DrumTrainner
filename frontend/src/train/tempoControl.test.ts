import { describe, expect, it } from "vitest";
import { feltBpm, percentOfSong, stepFelt, tempoBounds, tempoFromFelt } from "./tempoControl";

describe("unified tempo", () => {
  it("edits the chart BPM when there is no audio", () => {
    expect(tempoFromFelt(100, 80, false)).toEqual({ bpm: 80, rate: 1 });
    expect(feltBpm(100, 1, false, 80)).toBe(80);
    expect(tempoBounds(100, false)).toEqual({ min: 40, max: 320 });
  });

  it("treats a slower mp3 as the same BPM control", () => {
    expect(tempoFromFelt(120, 60, true)).toEqual({ bpm: 120, rate: 0.5 });
    expect(tempoFromFelt(120, 200, true).rate).toBe(1);
    expect(feltBpm(120, 0.5, true, 120)).toBe(60);
    expect(tempoBounds(120, true)).toEqual({ min: 60, max: 120 });
  });

  it("steps by 5 and clamps to the slider bounds", () => {
    expect(stepFelt(90, -1, { min: 40, max: 320 })).toBe(85);
    expect(stepFelt(42, -1, { min: 40, max: 320 })).toBe(40);
    expect(stepFelt(118, 1, { min: 60, max: 120 })).toBe(120);
  });

  it("maps the quick presets to a percent of the song tempo", () => {
    expect(percentOfSong(90, 50, true)).toEqual({ bpm: 90, rate: 0.5 });
    expect(percentOfSong(90, 75, true)).toEqual({ bpm: 90, rate: 0.75 });
    expect(percentOfSong(90, 100, true)).toEqual({ bpm: 90, rate: 1 });
    expect(percentOfSong(80, 50, false)).toEqual({ bpm: 40, rate: 1 });
    expect(percentOfSong(80, 100, false)).toEqual({ bpm: 80, rate: 1 });
  });
});
