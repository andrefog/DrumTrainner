import { describe, expect, it } from "vitest";
import { songToScore } from "../song/toScore";
import { fixtureText, noteAt } from "./testUtil";
import { openImport } from "./session";

describe("Clone Hero .chart importer", () => {
  const text = fixtureText("pro-tempo-triplet.chart");
  const session = openImport([{ name: "notes.chart", data: new TextEncoder().encode(text) }]);
  const expert = session.build(0, "expert");
  const expertPlus = session.build(0, "expert+");

  it("reads the header, tempo map, offset, and section names", () => {
    expect(session.kind).toBe("chart");
    expect(expert.song.title).toBe("Triplet Tempo");
    expect(expert.song.artist).toBe("Fixture");
    expect(expert.song.resolution).toBe(192);
    expect(expert.song.offsetMs).toBe(250);
    expect(expert.song.tempo).toEqual([
      { tick: 0, bpm: 120 },
      { tick: 384, bpm: 60 },
    ]);
    expect(expert.song.sections?.map((section) => section.name)).toEqual(["Groove", "Virada"]);
    expect(expert.drumStyle).toBe("pro");
  });

  it("maps a pro-drums triplet and the notes after the tempo change", () => {
    const { notes } = expert.song;
    expect(notes).toHaveLength(8);
    expect(noteAt(notes, 0, "kick").time).toBeCloseTo(0.25, 5);
    expect(noteAt(notes, 0, "snare").time).toBeCloseTo(0.25, 5);
    expect(noteAt(notes, 0, "hihat").flags?.cymbal).toBe(true);
    expect(noteAt(notes, 64, "snare").time).toBeCloseTo(0.25 + 1 / 6, 5);
    expect(noteAt(notes, 128, "snare").time).toBeCloseTo(0.25 + 1 / 3, 5);
    expect(noteAt(notes, 384, "tom_m").flags?.cymbal).toBeUndefined();
    expect(noteAt(notes, 384, "crash").flags?.cymbal).toBe(true);
    expect(noteAt(notes, 384, "crash").time).toBeCloseTo(1.25, 5);
    expect(noteAt(notes, 576, "snare").flags?.ghost).toBe(true);
    expect(noteAt(notes, 576, "snare").velocity).toBe(40);
    expect(noteAt(notes, 576, "snare").time).toBeCloseTo(2.25, 5);
    expect(expert.warnings.some((warning) => warning.includes("Expert+"))).toBe(true);
    expect(notes.some((note) => note.tick === 384 && note.lane === "kick")).toBe(false);
  });

  it("adds the double kick on Expert+ and keeps a one-bar player score in time", () => {
    expect(noteAt(expertPlus.song.notes, 384, "kick").lane).toBe("kick");
    const score = songToScore(expert.song);
    expect(score.notes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ bar: 0, t: 0, piece: "hihat_closed" }),
        expect.objectContaining({ bar: 0, t: expect.closeTo(1 / 3, 5), piece: "snare" }),
        expect.objectContaining({ bar: 0, t: expect.closeTo(2 / 3, 5), piece: "snare" }),
        expect.objectContaining({ bar: 0, t: 2, piece: "tom_mid" }),
        expect.objectContaining({ bar: 0, t: 2, piece: "crash" }),
        expect.objectContaining({ bar: 0, t: 3, piece: "snare", vel: 40 }),
      ]),
    );
    expect(score.bpm).toBe(120);
  });

  it("uses the hard chart when that difficulty is selected", () => {
    const hard = session.build(0, "hard");
    expect(hard.song.notes).toEqual([expect.objectContaining({ tick: 0, lane: "kick" })]);
  });
});
