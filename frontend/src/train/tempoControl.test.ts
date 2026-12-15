import { describe, expect, it } from "vitest";
import { feltBpm, tempoBounds, tempoFromFelt } from "./tempoControl";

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
});
