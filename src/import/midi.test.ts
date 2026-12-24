import { describe, expect, it } from "vitest";
import { songToScore } from "../song/toScore";
import { parseSong } from "../song/validate";
import { fixtureBytes, noteAt } from "./testUtil";
import { openImport } from "./session";

describe("General MIDI importer", () => {
  const session = openImport([{ name: "gm-tempo-triplet.mid", data: fixtureBytes("gm-tempo-triplet.mid") }]);
  const drums = session.tracks.find((track) => track.name === "Drums");
  const built = session.build(drums?.index ?? 0, "expert");

  it("picks the channel-10 drum track and keeps the piano track available", () => {
    expect(session.kind).toBe("gm-midi");
    expect(session.defaultTrack).toBe(drums?.index);
    expect(session.tracks.map((track) => track.name).sort()).toEqual(["Drums", "Piano"]);
    expect(drums?.channel).toBe(10);
  });

  it("follows the tempo change and an eighth-note triplet", () => {
    const { notes } = built.song;
    expect(noteAt(notes, 0, "kick").time).toBeCloseTo(0, 5);
    expect(noteAt(notes, 0, "snare").time).toBeCloseTo(0, 5);
    expect(noteAt(notes, 160, "snare").time).toBeCloseTo(1 / 6, 5);
    expect(noteAt(notes, 320, "snare").time).toBeCloseTo(1 / 3, 5);
    expect(noteAt(notes, 480, "hihat").time).toBeCloseTo(0.5, 5);
    expect(noteAt(notes, 480, "hihat").flags?.open).toBeUndefined();
    expect(noteAt(notes, 960, "hihat").time).toBeCloseTo(1, 5);
    expect(noteAt(notes, 960, "hihat").flags?.open).toBe(true);
    expect(noteAt(notes, 1440, "ride").time).toBeCloseTo(2, 5);
    expect(built.song.tempo[1]).toMatchObject({ tick: 960, bpm: 60 });
  });

  it("reports the unmapped stick hit instead of dropping it", () => {
    expect(built.song.notes.some((note) => note.tick === 1440 && note.lane !== "ride")).toBe(false);
    expect(built.unmapped).toEqual([{ note: 31, count: 1, label: "Baquetas" }]);
    expect(built.warnings.some((warning) => warning.includes("sem lane"))).toBe(true);
  });

  it("renders in the existing player as bar positions and piece ids", () => {
    const score = songToScore(built.song);
    expect(score.bpm).toBe(120);
    expect(score.timeSignature).toEqual([4, 4]);
    expect(score.notes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ bar: 0, t: 0, piece: "kick" }),
        expect.objectContaining({ bar: 0, t: expect.closeTo(1 / 3, 5), piece: "snare" }),
        expect.objectContaining({ bar: 0, t: 1, piece: "hihat_closed" }),
        expect.objectContaining({ bar: 0, t: 2, piece: "hihat_open" }),
        expect.objectContaining({ bar: 0, t: 3, piece: "ride" }),
      ]),
    );
  });

  it("round-trips through the song.json validator", () => {
    const again = parseSong(JSON.parse(JSON.stringify(built.song)));
    expect(again.ok).toBe(true);
  });
});

describe("Rock Band PART DRUMS importer", () => {
  const session = openImport([{ name: "rb-tempo-triplet.mid", data: fixtureBytes("rb-tempo-triplet.mid") }]);
  const drums = session.tracks.findIndex((track) => track.name === "PART DRUMS");
  const expert = session.build(drums, "expert");
  const expertPlus = session.build(drums, "expert+");

  it("defaults to PART DRUMS on Expert and offers Expert+", () => {
    expect(session.kind).toBe("chart-midi");
    expect(session.defaultTrack).toBe(drums);
    expect(session.showDifficulty).toBe(true);
    expect(session.hasDoubleKick).toBe(true);
    expect(session.defaultDifficulty).toBe("expert");
  });

  it("maps pro drums, a tom-marker triplet, and the tempo change", () => {
    const { notes } = expert.song;
    expect(noteAt(notes, 0, "kick").lane).toBe("kick");
    expect(noteAt(notes, 0, "hihat").flags?.cymbal).toBe(true);
    expect(noteAt(notes, 480, "snare").flags?.accent).toBe(true);
    expect(noteAt(notes, 480, "snare").velocity).toBe(127);
    expect(noteAt(notes, 960, "tom_a").time).toBeCloseTo(1, 4);
    expect(noteAt(notes, 1120, "tom_a").time).toBeCloseTo(1 + 1 / 6, 4);
    expect(noteAt(notes, 1280, "tom_a").time).toBeCloseTo(1 + 1 / 3, 4);
    expect(noteAt(notes, 960, "tom_a").flags?.cymbal).toBeUndefined();
    expect(noteAt(notes, 1920, "ride").flags?.cymbal).toBe(true);
    expect(noteAt(notes, 1920, "surdo").flags?.cymbal).toBeUndefined();
    expect(noteAt(notes, 2400, "hihat").flags?.ghost).toBe(true);
    expect(noteAt(notes, 2400, "hihat").time).toBeCloseTo(8 / 3, 3);
    expect(expert.song.tempo[1].bpm).toBeCloseTo(90, 2);
    expect(expert.song.notes.some((note) => note.tick === 1920 && note.lane === "kick")).toBe(false);
    expect(expert.warnings.some((warning) => warning.includes("Expert+"))).toBe(true);
    expect(expert.unmapped).toEqual([expect.objectContaining({ note: 36, count: 1 })]);
  });

  it("includes the 2× kick only on Expert+", () => {
    expect(noteAt(expertPlus.song.notes, 1920, "kick").lane).toBe("kick");
    expect(expertPlus.warnings.some((warning) => warning.includes("omitidas"))).toBe(false);
    expect(expertPlus.song.notes.length).toBe(expert.song.notes.length + 1);
  });
});
