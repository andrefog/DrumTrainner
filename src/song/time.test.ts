import { describe, expect, it } from "vitest";
import {
  beatAtMusicalSeconds,
  musicalSecondsAtBeat,
  normalizeTempoMap,
  roundSec,
  secondsAtTick,
  transportStartBeat,
} from "./time";

describe("tempo map", () => {
  const tempos = [
    { tick: 0, bpm: 120 },
    { tick: 960, bpm: 60 },
  ];

  it("places a quarter and a post-change quarter on the audio timeline", () => {
    expect(secondsAtTick(0, 480, tempos)).toBeCloseTo(0, 6);
    expect(secondsAtTick(480, 480, tempos)).toBeCloseTo(0.5, 6);
    expect(secondsAtTick(960, 480, tempos)).toBeCloseTo(1, 6);
    expect(secondsAtTick(1440, 480, tempos)).toBeCloseTo(2, 6);
  });

  it("spaces a triplet evenly inside one beat", () => {
    expect(secondsAtTick(160, 480, tempos)).toBeCloseTo(1 / 6, 6);
    expect(secondsAtTick(320, 480, tempos)).toBeCloseTo(1 / 3, 6);
  });

  it("rounds musical time to the nearest microsecond", () => {
    expect(roundSec(1 / 3)).toBe(0.333333);
    expect(roundSec(0.1 + 0.2)).toBe(0.3);
  });

  it("inverts musical seconds, including a positive chart offset", () => {
    const spans = normalizeTempoMap(tempos, 480);
    expect(beatAtMusicalSeconds(musicalSecondsAtBeat(3, spans), spans)).toBeCloseTo(3, 6);
    expect(beatAtMusicalSeconds(-0.25, spans)).toBeCloseTo(-0.5, 6);
    expect(transportStartBeat(spans, 0.25)).toBeCloseTo(-0.5, 6);
    expect(transportStartBeat(spans, 0)).toBe(0);
    expect(transportStartBeat(spans, -0.25)).toBe(0);
  });
});
