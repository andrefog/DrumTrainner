import { describe, expect, it } from "vitest";
import { emptySong } from "../editor/document";
import type { Song, SongNote } from "../song/types";
import { lessonForStep, planSong, songForStep, stepUnlocked } from "./songPlan";

describe("song sections", () => {
  it("finds a verse groove, a fill, and a chorus from repeated bars", () => {
    const song = chart();
    const steps = planSong(song);
    expect(steps.map((step) => step.name)).toEqual([
      "Groove do verso",
      "Virada 1",
      "Groove do refrão",
      "Juntando as partes",
      "Música inteira",
    ]);
    expect(steps.map((step) => [step.kind, step.startBar, step.barCount])).toEqual([
      ["groove", 0, 4],
      ["fill", 4, 1],
      ["groove", 5, 4],
      ["chain", 0, 9],
      ["song", 0, 9],
    ]);
    expect(stepUnlocked(steps[3], steps, { "bar-0": 2, "bar-4": 1, "bar-5": 2 })).toBe(false);
    expect(stepUnlocked(steps[3], steps, { "bar-0": 2, "bar-4": 2, "bar-5": 2 })).toBe(true);
    expect(stepUnlocked(steps[4], steps, { "bar-0": 2, "bar-4": 2, "bar-5": 2, chain: 1 })).toBe(false);
    expect(stepUnlocked(steps[4], steps, { chain: 2 })).toBe(true);
  });

  it("prefers section markers when the chart has them", () => {
    const song = chart();
    song.sections = [
      { tick: 0, name: "Verse" },
      { tick: 1920 * 4, name: "Fill" },
      { tick: 1920 * 5, name: "Chorus" },
    ];
    const steps = planSong(song).filter((step) => step.kind === "groove" || step.kind === "fill");
    expect(steps.map((step) => step.name)).toEqual(["Groove do verso", "Virada 1", "Groove do refrão"]);
  });

  it("builds a playable slice whose notes start at the downbeat", () => {
    const song = chart();
    const plan = planSong(song);
    const fill = plan.find((step) => step.kind === "fill");
    if (!fill) throw new Error("missing fill");
    const sliced = songForStep(song, fill, plan);
    expect(sliced.notes).toHaveLength(2);
    expect(Math.min(...sliced.notes.map((note) => note.tick ?? 0))).toBe(0);
    const lesson = lessonForStep(song, fill, plan, "metallica|sad but true");
    expect(lesson.chart.kind).toBe("slice");
    expect(lesson.title).toBe("Virada 1");
    expect(lesson.bpmMin).toBeLessThan(lesson.bpmTarget);
    expect(lesson.pieces).toContain("tom_high");
  });
});

function chart(): Song {
  const song = emptySong({ title: "Sad But True", artist: "Metallica", bpm: 120, numerator: 4, denominator: 4 });
  const notes: SongNote[] = [];
  for (let bar = 0; bar < 4; bar++) notes.push(...groove(bar, "kick"));
  notes.push(
    { tick: 1920 * 4, lane: "tom_a", velocity: 100 },
    { tick: 1920 * 4 + 960, lane: "tom_m", velocity: 100 },
  );
  for (let bar = 5; bar < 9; bar++) notes.push(...groove(bar, "hihat"));
  return { ...song, notes };
}

function groove(bar: number, hat: "kick" | "hihat"): SongNote[] {
  const start = bar * 1920;
  return [
    { tick: start, lane: hat, velocity: 100 },
    { tick: start + 480, lane: "snare", velocity: 110 },
    { tick: start + 960, lane: hat, velocity: 90 },
    { tick: start + 1440, lane: "snare", velocity: 110 },
  ];
}
