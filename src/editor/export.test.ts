import { describe, expect, it } from "vitest";
import { openImport } from "../import/session";
import { assertSong } from "../song/validate";
import type { LaneId, Song, SongNote } from "../song/types";
import { songToChart } from "./export/chartText";
import { fileStem } from "./export/download";
import { songToMidi } from "./export/midiFile";
import { songToJson } from "./export/songJson";
import { paintCell, retime, setAccent, setGhost, setOpenHat } from "./notes";
import { createExercise } from "./templates";
import { stepTicks } from "./types";

function sample(): Song {
  const created = createExercise({
    title: "Groove de teste",
    artist: "Bateria",
    bpm: 120,
    numerator: 4,
    denominator: 4,
    bars: 2,
    template: "rock-hats",
  });
  const step = stepTicks(480, "sixteenth");
  let song = setAccent(created.song, "snare", 480, true);
  song = setGhost(song, "snare", 1440, true);
  song = setOpenHat(song, 240, true);
  song = paintCell(song, "tom_a", 120, step, "add");
  song = paintCell(song, "tom_m", 360, step, "add");
  song = paintCell(song, "ride", 1680, step, "add");
  song = paintCell(song, "crash", 1920, step, "add");
  song = paintCell(song, "surdo", 2040, step, "add");
  return retime({
    ...song,
    offsetMs: 250,
    tempo: [...song.tempo, { tick: 1920, bpm: 90 }],
    sections: [
      { tick: 0, name: "Groove" },
      { tick: 1920, name: "Virada" },
    ],
  });
}

function imported(name: string, data: Uint8Array): Song {
  return openImport([{ name, data }]).build(0, "expert").song;
}

function identity(note: SongNote) {
  return { tick: note.tick, lane: note.lane, velocity: note.velocity, flags: note.flags ?? null };
}

describe("export round trip", () => {
  const song = sample();

  it("reimports DrumTrainner JSON with the notes, tempo, meter, and offset intact", () => {
    const normalized = assertSong(JSON.parse(songToJson(song)));
    const again = imported(`${fileStem(song.title)}.json`, new TextEncoder().encode(songToJson(song)));
    expect(again.title).toBe(normalized.title);
    expect(again.artist).toBe(normalized.artist);
    expect(again.resolution).toBe(normalized.resolution);
    expect(again.offsetMs).toBe(250);
    expect(again.tempo).toEqual(normalized.tempo);
    expect(again.timeSignatures).toEqual(normalized.timeSignatures);
    expect(again.sections).toEqual(normalized.sections);
    expect(again.notes.map(identity)).toEqual(normalized.notes.map(identity));
  });

  it("reimports a Clone Hero chart with lanes, accents, ghosts, and the sync track", () => {
    const text = songToChart(song);
    expect(text).toContain("[ExpertDrums]");
    expect(text).toContain("TS 4");
    expect(text).toContain("B 120000");
    expect(text).toContain("B 90000");
    const again = imported("notes.chart", new TextEncoder().encode(text));
    expect(again.title).toBe("Groove de teste");
    expect(again.artist).toBe("Bateria");
    expect(again.resolution).toBe(480);
    expect(again.offsetMs).toBe(250);
    expect(again.tempo).toEqual([
      { tick: 0, bpm: 120 },
      { tick: 1920, bpm: 90 },
    ]);
    expect(again.timeSignatures[0]).toMatchObject({ numerator: 4, denominator: 4 });
    expect(again.sections?.map((section) => section.name)).toEqual(["Groove", "Virada"]);
    expect(laneTicks(again, "kick")).toEqual(laneTicks(song, "kick"));
    expect(laneTicks(again, "snare")).toEqual(laneTicks(song, "snare"));
    expect(laneTicks(again, "hihat")).toEqual(laneTicks(song, "hihat"));
    expect(laneTicks(again, "tom_a")).toEqual([120]);
    expect(laneTicks(again, "tom_m")).toEqual([360]);
    expect(laneTicks(again, "ride")).toEqual([1680]);
    expect(laneTicks(again, "crash")).toEqual([1920]);
    expect(laneTicks(again, "surdo")).toEqual([2040]);
    expect(noteAt(again, 480, "snare")).toMatchObject({ velocity: 127, flags: { accent: true } });
    expect(noteAt(again, 1440, "snare")).toMatchObject({ velocity: 40, flags: { ghost: true } });
    expect(noteAt(again, 0, "hihat").flags?.cymbal).toBe(true);
    expect(noteAt(again, 240, "hihat").flags?.open).toBeUndefined();
    expect(noteAt(again, 1680, "ride").flags?.cymbal).toBe(true);
    expect(noteAt(again, 120, "tom_a").flags?.cymbal).toBeUndefined();
  });

  it("reimports a channel-10 MIDI file through the General MIDI importer", () => {
    const name = `${fileStem(song.title)}.mid`;
    const again = imported(name, songToMidi(song));
    expect(again.title).toBe("Groove de teste");
    expect(again.resolution).toBe(480);
    expect(again.tempo[0].bpm).toBeCloseTo(120, 2);
    expect(again.tempo[1]).toMatchObject({ tick: 1920 });
    expect(again.tempo[1].bpm).toBeCloseTo(90, 2);
    expect(again.timeSignatures[0]).toMatchObject({ numerator: 4, denominator: 4 });
    expect(again.sections?.map((section) => section.name)).toEqual(["Groove", "Virada"]);
    for (const lane of ["kick", "snare", "hihat", "tom_a", "tom_m", "ride", "crash", "surdo"] as const) {
      expect(laneTicks(again, lane)).toEqual(laneTicks(song, lane));
    }
    expect(noteAt(again, 0, "hihat").velocity).toBe(90);
    expect(noteAt(again, 240, "hihat")).toMatchObject({ velocity: 70, flags: { open: true } });
    expect(noteAt(again, 480, "snare").velocity).toBe(127);
    expect(noteAt(again, 1440, "snare").velocity).toBe(40);
    expect(noteAt(again, 1680, "ride").flags?.cymbal).toBe(true);
    expect(noteAt(again, 1920, "crash").flags?.cymbal).toBe(true);
  });

  it("keeps a 6/8 empty exercise's meter in every format", () => {
    const doc = createExercise({
      title: "Seis por oito",
      artist: "Estudo",
      bpm: 80,
      numerator: 6,
      denominator: 8,
      bars: 2,
      template: "blank",
    });
    const json = imported("Seis por oito.json", new TextEncoder().encode(songToJson(doc.song)));
    expect(json.timeSignatures[0]).toMatchObject({ numerator: 6, denominator: 8 });
    expect(json.tempo[0].bpm).toBe(80);
    const chart = imported("notes.chart", new TextEncoder().encode(songToChart(doc.song)));
    expect(chart.timeSignatures[0]).toMatchObject({ numerator: 6, denominator: 8 });
    expect(songToChart(doc.song)).toContain("TS 6 3");
    const midi = imported("Seis por oito.mid", songToMidi(doc.song));
    expect(midi.timeSignatures[0]).toMatchObject({ numerator: 6, denominator: 8 });
    expect(midi.tempo[0].bpm).toBeCloseTo(80, 2);
    expect(midi.title).toBe("Seis por oito");
  });
});

function laneTicks(song: Song, lane: LaneId): number[] {
  return song.notes.filter((note) => note.lane === lane).map((note) => note.tick ?? -1);
}

function noteAt(song: Song, tick: number, lane: LaneId): SongNote {
  const note = song.notes.find((item) => item.tick === tick && item.lane === lane);
  if (!note) throw new Error(`missing ${lane} @ ${tick}`);
  return note;
}
