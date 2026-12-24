import { describe, expect, it } from "vitest";
import { GOOD_MS, PERFECT_MS, POOR_MS } from "../pieces/mapping";
import {
  Scoreboard,
  averageTiming,
  classifyDelta,
  hitDeltaMs,
  liveTimingLabel,
  rememberTiming,
  tendencyLabel,
  timingGauge,
  windowBeats,
} from "./scoring";

describe("hit windows", () => {
  it("uses Perfeito at ±45 ms, Bom at ±100 ms, Ruim at ±160 ms, and Errou beyond", () => {
    expect(PERFECT_MS).toBe(45);
    expect(GOOD_MS).toBe(100);
    expect(POOR_MS).toBe(160);
    expect(classifyDelta(0)).toBe("perfect");
    expect(classifyDelta(45)).toBe("perfect");
    expect(classifyDelta(-45)).toBe("perfect");
    expect(classifyDelta(45.1)).toBe("good");
    expect(classifyDelta(-80)).toBe("good");
    expect(classifyDelta(100)).toBe("good");
    expect(classifyDelta(-100)).toBe("good");
    expect(classifyDelta(100.1)).toBe("poor");
    expect(classifyDelta(-140)).toBe("poor");
    expect(classifyDelta(160)).toBe("poor");
    expect(classifyDelta(160.1)).toBe("miss");
    expect(classifyDelta(-180)).toBe("miss");
  });

  it("measures the hit delta in real time after offset and playback speed", () => {
    const originAc = 5;
    const rate = 0.5;
    const noteFileSec = 2 + 1.35;
    const anchorFileSec = 1.35;
    const expected = originAc + (noteFileSec - anchorFileSec) / rate;
    expect(expected).toBeCloseTo(9, 5);
    expect(classifyDelta(hitDeltaMs(expected, 9))).toBe("perfect");
    expect(classifyDelta(hitDeltaMs(expected, 9.08))).toBe("good");
    expect(hitDeltaMs(expected, 9.08)).toBeCloseTo(80, 5);
    expect(classifyDelta(hitDeltaMs(expected, 9 - 0.12))).toBe("poor");
    expect(classifyDelta(hitDeltaMs(expected, 9 - 0.18))).toBe("miss");
  });

  it("shrinks the beat search window when the song is slowed", () => {
    const full = windowBeats(160, 0.5, 1);
    const half = windowBeats(160, 0.5, 0.5);
    expect(half).toBeCloseTo(full / 2, 5);
  });
});

describe("scoreboard", () => {
  it("scores perfect, good, poor, and miss judgements while keeping the max combo", () => {
    const board = new Scoreboard();
    board.register("perfect", -10);
    board.register("perfect", -8);
    board.register("good", 40);
    expect(board.combo).toBe(3);
    expect(board.maxCombo).toBe(3);
    expect(board.score).toBe(250);
    board.register("poor", 130);
    expect(board.combo).toBe(4);
    expect(board.poor).toBe(1);
    expect(board.score).toBe(275);
    board.markMiss();
    expect(board.combo).toBe(0);
    expect(board.maxCombo).toBe(4);
    expect(board.miss).toBe(1);
    expect(board.accuracy()).toBe(55);
    expect(board.summary()).toMatchObject({
      perfect: 2,
      good: 1,
      poor: 1,
      miss: 1,
      maxCombo: 4,
      score: 275,
    });
  });

  it("raises the multiplier on the hit that reaches the combo tier", () => {
    const board = new Scoreboard();
    for (let i = 0; i < 10; i++) board.register("perfect", 0);
    expect(board.combo).toBe(10);
    expect(board.score).toBe(1100);
  });
});

describe("rush and drag", () => {
  it("rolls the average and names rushing versus dragging", () => {
    let samples: number[] = [];
    for (const delta of [-20, -30, -10, -40]) samples = rememberTiming(samples, delta, 8);
    expect(averageTiming(samples)).toBe(-25);
    expect(liveTimingLabel(-25)).toBe("Correndo");
    expect(tendencyLabel(-25)).toBe("adiantado");
    expect(timingGauge(-25)).toBeCloseTo(-25 / 80, 5);

    samples = rememberTiming([], 40, 8);
    samples = rememberTiming(samples, 50, 8);
    expect(averageTiming(samples)).toBe(45);
    expect(liveTimingLabel(45)).toBe("Atrasando");
    expect(tendencyLabel(45)).toBe("atrasado");

    expect(liveTimingLabel(4)).toBe("No tempo");
    expect(tendencyLabel(-6)).toBe("no tempo");
    expect(timingGauge(400)).toBe(1);
    expect(timingGauge(-400)).toBe(-1);
  });

  it("keeps only the latest hits in the rolling window", () => {
    let samples: number[] = [];
    for (let i = 0; i < 10; i++) samples = rememberTiming(samples, i, 8);
    expect(samples).toEqual([2, 3, 4, 5, 6, 7, 8, 9]);
  });
});
