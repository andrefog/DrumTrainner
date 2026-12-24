import { describe, expect, it } from "vitest";
import { bpmPresets, feltBpm, originalTempo, stepFelt, tempoFromFelt } from "./tempoControl";

describe("unified tempo", () => {
  it("edits free BPM without min or max caps", () => {
    expect(tempoFromFelt(100, 80, false)).toEqual({ bpm: 80, rate: 1 });
    expect(tempoFromFelt(100, 20, false)).toEqual({ bpm: 20, rate: 1 });
    expect(tempoFromFelt(100, 480, false)).toEqual({ bpm: 480, rate: 1 });
    expect(feltBpm(100, 1, false, 20)).toBe(20);
    expect(feltBpm(100, 1, false, 480)).toBe(480);
  });

  it("scales audio playback rate both below 50% and above 100%", () => {
    expect(tempoFromFelt(120, 60, true)).toEqual({ bpm: 120, rate: 0.5 });
    expect(tempoFromFelt(120, 30, true)).toEqual({ bpm: 120, rate: 0.25 });
    expect(tempoFromFelt(120, 240, true)).toEqual({ bpm: 120, rate: 2 });
    expect(feltBpm(120, 0.5, true, 120)).toBe(60);
    expect(feltBpm(120, 2, true, 120)).toBe(240);
  });

  it("steps by 5 without artificial min/max caps (floors only at 1 BPM)", () => {
    expect(stepFelt(90, -1)).toBe(85);
    expect(stepFelt(25, -1)).toBe(20);
    expect(stepFelt(3, -1)).toBe(1);
    expect(stepFelt(320, 1)).toBe(325);
  });

  it("computes real BPM presets and restores the original BPM", () => {
    expect(bpmPresets(200)).toEqual([100, 150, 250]);
    expect(originalTempo(200, true)).toEqual({ bpm: 200, rate: 1 });
    expect(originalTempo(127, false)).toEqual({ bpm: 127, rate: 1 });
  });
});
