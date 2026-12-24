import { describe, expect, it } from "vitest";
import { fixtureBytes } from "../import/testUtil";
import { openImport } from "../import/session";
import { labelForTrack, melodicPartsFromMidi, pitchForMidi } from "./instrumentParts";

describe("melodic instrument parts", () => {
  it("names the families in Portuguese and keeps an unknown MIDI name", () => {
    expect(labelForTrack("PART GUITAR")).toBe("Guitarra");
    expect(labelForTrack("PART BASS")).toBe("Baixo");
    expect(labelForTrack("Vocals")).toBe("Voz");
    expect(labelForTrack("Piano")).toBe("Teclado");
    expect(labelForTrack("Violin")).toBe("Violin");
  });

  it("plays the piano track and skips the drum kit", () => {
    const session = openImport([{ name: "band.mid", data: fixtureBytes("gm-tempo-triplet.mid") }]);
    const drums = session.tracks.find((track) => track.name === "Drums");
    const parts = session.melodic("expert", drums?.index ?? 0);
    expect(parts.map((part) => part.label)).toEqual(["Teclado"]);
    expect(parts[0].notes.length).toBeGreaterThan(0);
    expect(parts[0].notes.every((note) => note.midi >= 24 && note.midi <= 96)).toBe(true);
  });

  it("drops chart frets into the family range", () => {
    expect(pitchForMidi("PART GUITAR", 96)).toBeGreaterThanOrEqual(52);
    expect(pitchForMidi("PART GUITAR", 96)).toBeLessThan(64);
    expect(pitchForMidi("Piano", 60)).toBe(60);
    expect(melodicPartsFromMidi({
      ppq: 480,
      tracks: [
        { name: "Drums", channel: 9, notes: [{ tick: 0, value: 36, velocity: 100, durationTicks: 10 }] },
        { name: "Lead", channel: 0, notes: [{ tick: 480, value: 67, velocity: 80, durationTicks: 240 }] },
      ],
    }, 0).map((part) => part.notes[0].beat)).toEqual([1]);
  });
});
