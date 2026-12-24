import { describe, expect, it } from "vitest";
import type { LaneId, Song } from "../song/types";
import { barTicks, barWidthTicks, beatUnitTicks } from "./meter";
import {
  noteInCell,
  paintCell,
  setAccent,
  setGhost,
  setOpenHat,
  setVelocity,
  swapTomCymbal,
} from "./notes";
import { quantizeTick, stepTicks } from "./types";
import { createExercise } from "./templates";

const song = () =>
  createExercise({
    title: "Grade",
    artist: "",
    bpm: 120,
    numerator: 4,
    denominator: 4,
    bars: 1,
    template: "blank",
  }).song;

function at(chart: Song, tick: number, lane: LaneId) {
  return chart.notes.find((note) => note.tick === tick && note.lane === lane);
}

describe("grid snap", () => {
  it("lands sixteenth notes and eighth-note triplets on integer ticks", () => {
    expect(stepTicks(480, "quarter")).toBe(480);
    expect(stepTicks(480, "eighth")).toBe(240);
    expect(stepTicks(480, "sixteenth")).toBe(120);
    expect(stepTicks(480, "triplet")).toBe(160);
    expect(stepTicks(192, "sixteenth")).toBe(48);
    expect(stepTicks(192, "triplet")).toBe(64);
  });

  it("quantizes to the nearest grid line", () => {
    expect(quantizeTick(150, 160)).toBe(160);
    expect(quantizeTick(80, 160)).toBe(160);
    expect(quantizeTick(79, 160)).toBe(0);
  });

  it("builds one column of sixteenths and one of triplets in 4/4", () => {
    const chart = song();
    expect(barWidthTicks(chart)).toBe(1920);
    expect(barTicks(chart, 0, stepTicks(480, "sixteenth"))).toHaveLength(16);
    expect(barTicks(chart, 0, stepTicks(480, "triplet"))).toHaveLength(12);
    expect(beatUnitTicks(chart)).toBe(480);
  });
});

describe("grid editing", () => {
  const step = stepTicks(480, "sixteenth");

  it("paints a note on and does not toggle it off while still adding", () => {
    const once = paintCell(song(), "snare", 240, step, "add");
    const twice = paintCell(once, "snare", 240, step, "add");
    expect(twice).toBe(once);
    expect(at(once, 240, "snare")).toMatchObject({ velocity: 100, lane: "snare" });
  });

  it("removes the nearest off-grid note in the cell", () => {
    const withOff = paintCell(song(), "kick", 100, step, "add");
    expect(at(withOff, 100, "kick")).toBeTruthy();
    expect(noteInCell(withOff.notes, "kick", 120, step)?.tick).toBe(100);
    expect(paintCell(withOff, "kick", 0, step, "remove")).toBe(withOff);
    const cleared = paintCell(withOff, "kick", 120, step, "remove");
    expect(cleared.notes).toHaveLength(0);
  });

  it("sets velocity, accent, ghost, and an open hi-hat without sharing flag objects", () => {
    let chart = paintCell(song(), "snare", 0, step, "add");
    chart = paintCell(chart, "hihat", 120, step, "add");
    chart = setVelocity(chart, "snare", 0, 80);
    expect(at(chart, 0, "snare")).toMatchObject({ velocity: 80 });
    expect(at(chart, 0, "snare")?.flags).toBeUndefined();
    chart = setAccent(chart, "snare", 0, true);
    expect(at(chart, 0, "snare")).toMatchObject({ velocity: 127, flags: { accent: true } });
    chart = setGhost(chart, "snare", 0, true);
    expect(at(chart, 0, "snare")?.flags?.accent).toBeUndefined();
    expect(at(chart, 0, "snare")).toMatchObject({ velocity: 40, flags: { ghost: true } });
    chart = setOpenHat(chart, 120, true);
    expect(at(chart, 120, "hihat")?.flags).toEqual({ cymbal: true, open: true });
    const before = at(chart, 120, "hihat");
    const closed = setOpenHat(chart, 120, false);
    expect(at(closed, 120, "hihat")?.flags).toEqual({ cymbal: true });
    expect(before?.flags?.open).toBe(true);
  });

  it("swaps a tom and its cymbal, and exchanges them when both cells are full", () => {
    let chart = paintCell(song(), "tom_a", 0, step, "add");
    const moved = swapTomCymbal(chart, "tom_a", 0);
    expect(at(moved, 0, "hihat")?.flags?.cymbal).toBe(true);
    expect(at(moved, 0, "tom_a")).toBeUndefined();
    chart = paintCell(moved, "tom_a", 0, step, "add");
    const swapped = swapTomCymbal(chart, "hihat", 0);
    expect(at(swapped, 0, "tom_a")).toBeTruthy();
    expect(at(swapped, 0, "hihat")?.flags?.cymbal).toBe(true);
  });
});
