import { describe, expect, it } from "vitest";
import { classifyDelta, hitDeltaMs } from "../judge/scoring";
import { AudioClock } from "./AudioClock";
import { fileAdvance, prerollDelay, stretchedDelta } from "./transport";

describe("transport rate", () => {
  it("stretches file time into real time and back", () => {
    expect(stretchedDelta(2, 0.5)).toBe(4);
    expect(fileAdvance(4, 0.5)).toBe(2);
    expect(fileAdvance(-1, 0.5)).toBe(0);
    expect(prerollDelay(-1.5, 0.5)).toBe(3);
    expect(prerollDelay(1, 0.5)).toBe(0);
  });

  it("keeps chart time, offset, and hit windows on the slowed clock", () => {
    const clock = new AudioClock();
    clock.bpm = 120;
    clock.setSongOffsetSec(1.35);
    clock.pausedBeats = 0;
    clock.origin = 5;
    clock.playbackRate = 0.5;
    clock.playing = true;
    clock.paused = false;
    clock.now = () => 7;

    const fileAtAnchor = clock.audioTimeForBeat(0);
    expect(fileAtAnchor).toBeCloseTo(1.35, 5);
    expect(clock.timeForBeat(4)).toBeCloseTo(5 + stretchedDelta(2, 0.5), 5);
    expect(clock.currentBeat()).toBeCloseTo(2, 5);

    const expected = clock.timeForBeat(4);
    expect(classifyDelta(hitDeltaMs(expected, expected + 0.02))).toBe("perfect");
    expect(classifyDelta(hitDeltaMs(expected, expected + 0.07))).toBe("good");
    expect(classifyDelta(hitDeltaMs(expected, expected + 0.13))).toBe("poor");
    expect(classifyDelta(hitDeltaMs(expected, expected + 0.18))).toBe("miss");
  });

  it("holds the chart still until a future downbeat", () => {
    const clock = new AudioClock();
    clock.bpm = 100;
    clock.pausedBeats = 8;
    clock.origin = 20;
    clock.playing = true;
    clock.paused = false;
    clock.now = () => 18;
    expect(clock.currentBeat()).toBe(8);
  });

  it("applies live playbackRate changes immediately while playing without pausing", () => {
    const clock = new AudioClock();
    let now = 10;
    clock.now = () => now;
    clock.bpm = 120;
    clock.pausedBeats = 0;
    clock.origin = 10;
    clock.playing = true;
    clock.paused = false;

    now = 11; // 1s at 120 BPM (rate 1) => 2 beats
    expect(clock.currentBeat()).toBeCloseTo(2, 5);

    clock.setPlaybackRate(2); // immediately switch to 240 BPM while playing
    expect(clock.playing).toBe(true);
    expect(clock.paused).toBe(false);
    expect(clock.currentBeat()).toBeCloseTo(2, 5);

    now = 12; // 1s at 240 BPM (rate 2) => +4 beats => beat 6
    expect(clock.currentBeat()).toBeCloseTo(6, 5);
    expect(clock.effectiveBeat()).toBeCloseTo(6, 5);
  });
});
