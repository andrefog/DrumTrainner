import { describe, expect, it } from "vitest";
import type { LaneId, Song } from "../song/types";
import { createExercise, kickSnareBeats } from "./templates";

function ticks(song: Song, lane: LaneId): number[] {
  return song.notes.filter((note) => note.lane === lane).map((note) => note.tick ?? -1);
}

describe("beginner groove templates", () => {
  it("builds an empty chart with the requested bars, title, and meter", () => {
    const doc = createExercise({
      title: "  Vazio  ",
      artist: "Sala",
      bpm: 90,
      numerator: 3,
      denominator: 4,
      bars: 0,
      template: "blank",
    });
    expect(doc.barCount).toBe(1);
    expect(doc.song.notes).toEqual([]);
    expect(doc.song.title).toBe("Vazio");
    expect(doc.song.artist).toBe("Sala");
    expect(doc.song.tempo).toEqual([{ tick: 0, bpm: 90 }]);
    expect(doc.song.timeSignatures[0]).toMatchObject({ numerator: 3, denominator: 4 });
    expect(doc.song.resolution).toBe(480);
  });

  it("places kick and snare on the strong beats of 4/4 and 3/4", () => {
    expect(kickSnareBeats(4, 4)).toEqual({ kick: [0, 2], snare: [1, 3] });
    expect(kickSnareBeats(3, 4)).toEqual({ kick: [0], snare: [1, 2] });
    const rock = createExercise({
      title: "Base",
      artist: "",
      bpm: 100,
      numerator: 4,
      denominator: 4,
      bars: 1,
      template: "kick-snare",
    });
    expect(ticks(rock.song, "kick")).toEqual([0, 960]);
    expect(ticks(rock.song, "snare")).toEqual([480, 1440]);
    const waltz = createExercise({
      title: "Valsa",
      artist: "",
      bpm: 100,
      numerator: 3,
      denominator: 4,
      bars: 1,
      template: "kick-snare",
    });
    expect(ticks(waltz.song, "kick")).toEqual([0]);
    expect(ticks(waltz.song, "snare")).toEqual([480, 960]);
  });

  it("fills a 4/4 rock bar with eighth-note hats, kick on 1 and 3, and snare on 2 and 4", () => {
    const doc = createExercise({
      title: "Rock",
      artist: "",
      bpm: 100,
      numerator: 4,
      denominator: 4,
      bars: 2,
      template: "rock-hats",
    });
    expect(doc.barCount).toBe(2);
    expect(ticks(doc.song, "hihat")).toEqual([0, 240, 480, 720, 960, 1200, 1440, 1680, 1920, 2160, 2400, 2640, 2880, 3120, 3360, 3600]);
    expect(ticks(doc.song, "kick")).toEqual([0, 960, 1920, 2880]);
    expect(ticks(doc.song, "snare")).toEqual([480, 1440, 2400, 3360]);
    const down = doc.song.notes.find((note) => note.lane === "hihat" && note.tick === 0);
    const off = doc.song.notes.find((note) => note.lane === "hihat" && note.tick === 240);
    expect(down).toMatchObject({ velocity: 90, flags: { cymbal: true } });
    expect(off).toMatchObject({ velocity: 70, flags: { cymbal: true } });
  });
});
