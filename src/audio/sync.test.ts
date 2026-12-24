import { describe, expect, it } from "vitest";
import { AudioClock } from "./AudioClock";
import { chartNoteTimesSec, estimateOffset, tapSyncOffsetMs } from "./sync";
import type { Song } from "../song/types";

const RATE = 22050;

const PATTERN = [12, 12.47, 13.11, 14.02, 14.28, 16.55, 17.08, 20.22, 21.04, 28.41, 29.07, 40.16];

function renderHits(times: number[]): Float32Array {
  const last = times.reduce((max, time) => Math.max(max, time), 0);
  const out = new Float32Array(Math.ceil((last + 0.08) * RATE));
  const burst = Math.round(0.004 * RATE);
  for (const time of times) {
    const at = Math.round(time * RATE);
    for (let i = 0; i < burst; i++) {
      const pos = at + i;
      if (pos < 0 || pos >= out.length) continue;
      const env = Math.exp(-i / (RATE * 0.0007));
      out[pos] += env * (((i * 17) % 5) - 2);
    }
  }
  return out;
}

function songWith(notes: Song["notes"], offsetMs = 0): Song {
  return {
    version: 1,
    title: "Sync",
    artist: "Teste",
    resolution: 480,
    offsetMs,
    tempo: [{ tick: 0, bpm: 120 }],
    timeSignatures: [{ tick: 0, numerator: 4, denominator: 4 }],
    notes,
  };
}

describe("estimateOffset", () => {
  it("recovers a positive offset from a drum stem with intro silence", () => {
    const offset = 1.35;
    const result = estimateOffset({
      samples: renderHits(PATTERN.map((time) => time + offset)),
      sampleRate: RATE,
      noteTimesSec: PATTERN,
      kind: "drums",
    });
    expect(result.applied).toBe(true);
    expect(result.fallback).toBe(false);
    expect(Math.abs(result.offsetMs - 1350)).toBeLessThanOrEqual(20);
    expect(result.message).toMatch(/bateria separada/);
    expect(result.message).not.toMatch(/Demucs/);
  });

  it("recovers a negative offset from a drum stem", () => {
    const offset = -0.82;
    const result = estimateOffset({
      samples: renderHits(PATTERN.map((time) => time + offset)),
      sampleRate: RATE,
      noteTimesSec: PATTERN,
      kind: "drums",
    });
    expect(result.applied).toBe(true);
    expect(result.fallback).toBe(false);
    expect(Math.abs(result.offsetMs - -820)).toBeLessThanOrEqual(20);
  });

  it("still aligns raw audio and says Demucs is more accurate", () => {
    const offset = 1.35;
    const result = estimateOffset({
      samples: renderHits(PATTERN.map((time) => time + offset)),
      sampleRate: RATE,
      noteTimesSec: PATTERN,
      kind: "raw",
    });
    expect(Math.abs(result.offsetMs - 1350)).toBeLessThanOrEqual(20);
    expect(result.message).toMatch(/Demucs/);
  });

  it("falls back to the first onset when the audio does not match the chart", () => {
    const result = estimateOffset({
      samples: renderHits([3.2]),
      sampleRate: RATE,
      noteTimesSec: PATTERN,
      kind: "raw",
    });
    expect(result.fallback).toBe(true);
    expect(Math.abs(result.offsetMs - Math.round((3.2 - PATTERN[0]) * 1000))).toBeLessThanOrEqual(20);
    expect(result.message).toMatch(/primeiro ataque/);
  });

  it("does not invent an offset from silence", () => {
    const result = estimateOffset({
      samples: new Float32Array(RATE),
      sampleRate: RATE,
      noteTimesSec: PATTERN,
      kind: "drums",
    });
    expect(result.applied).toBe(false);
    expect(result.offsetMs).toBe(0);
  });
});

describe("chart note times", () => {
  it("uses ticks and ignores an offset already stored on the song", () => {
    const fromTicks = chartNoteTimesSec(songWith([{ tick: 960, lane: "kick", velocity: 100 }], 500));
    expect(fromTicks[0]).toBeCloseTo(1, 5);
    const fromTime = chartNoteTimesSec(songWith([{ time: 1.5, lane: "snare", velocity: 90 }], 500));
    expect(fromTime[0]).toBeCloseTo(1, 5);
  });
});

describe("tap sync and the player clock", () => {
  it("places the first note at the marked audio position", () => {
    const clock = new AudioClock();
    clock.bpm = 120;
    const firstNoteSec = 2;
    const heardAt = 3.35;
    const offsetMs = tapSyncOffsetMs(firstNoteSec, heardAt);
    expect(offsetMs).toBe(1350);
    clock.setSongOffsetSec(offsetMs / 1000);
    expect(clock.audioTimeForBeat(4)).toBeCloseTo(heardAt, 5);
  });

  it("a negative tap moves the chart earlier, not further away", () => {
    const clock = new AudioClock();
    clock.bpm = 120;
    const offsetMs = tapSyncOffsetMs(2, 1.18);
    expect(offsetMs).toBe(-820);
    clock.setSongOffsetSec(offsetMs / 1000);
    expect(clock.audioTimeForBeat(4)).toBeCloseTo(1.18, 5);
  });

  it("positive offsetMs delays highway notes by that many seconds", () => {
    const clock = new AudioClock();
    clock.bpm = 120;
    const beat = 4;
    const unshifted = clock.audioTimeForBeat(beat);
    clock.setSongOffsetSec(1.35);
    expect(clock.audioTimeForBeat(beat) - unshifted).toBeCloseTo(1.35, 5);
    clock.setSongOffsetSec(-0.82);
    expect(clock.audioTimeForBeat(beat) - unshifted).toBeCloseTo(-0.82, 5);
  });

  it("tapping again at the aligned position keeps the same offset", () => {
    const clock = new AudioClock();
    clock.bpm = 120;
    clock.setSongOffsetSec(1.35);
    const again = tapSyncOffsetMs(2, clock.audioTimeForBeat(4));
    expect(again).toBe(1350);
  });
});
