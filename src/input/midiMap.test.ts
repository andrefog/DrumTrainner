import { describe, expect, it } from "vitest";
import {
  ALESIS_NITRO_PRO_XL,
  GM_COMPAT_NOTES,
  MIDI_MAP_STORAGE_KEY,
  PadMap,
  buildNoteMap,
  learnNote,
  notesForPiece,
  parseLearned,
  type MidiStorage,
} from "./midiMap";

function memoryStorage(initial = ""): MidiStorage & { raw: string | null; key: string | null } {
  const box: MidiStorage & { raw: string | null; key: string | null } = {
    raw: initial || null,
    key: initial ? MIDI_MAP_STORAGE_KEY : null,
    getItem(key) {
      return box.key === key ? box.raw : null;
    },
    setItem(key, value) {
      box.key = key;
      box.raw = value;
    },
    removeItem() {
      box.raw = null;
    },
  };
  return box;
}

describe("Alesis Nitro Pro XL preset", () => {
  it("maps the kit's GM notes onto the chart lanes", () => {
    const map = buildNoteMap([]);
    expect(map.get(36)).toBe("kick");
    expect(map.get(38)).toBe("snare");
    expect(map.get(40)).toBe("snare");
    expect(map.get(42)).toBe("hihat_closed");
    expect(map.get(44)).toBe("hihat_pedal");
    expect(map.get(46)).toBe("hihat_open");
    expect(map.get(48)).toBe("tom_high");
    expect(map.get(50)).toBe("tom_high");
    expect(map.get(45)).toBe("tom_mid");
    expect(map.get(47)).toBe("tom_mid");
    expect(map.get(43)).toBe("tom_floor");
    expect(map.get(58)).toBe("tom_floor");
    expect(map.get(49)).toBe("crash");
    expect(map.get(55)).toBe("crash");
    expect(map.get(57)).toBe("crash");
    expect(map.get(51)).toBe("ride");
    expect(map.get(53)).toBe("ride");
    expect(map.get(59)).toBe("ride");
  });

  it("keeps standard GM notes that the preset does not use", () => {
    const map = buildNoteMap([]);
    expect(map.get(35)).toBe("kick");
    expect(map.get(37)).toBe("snare");
    expect(map.get(41)).toBe("tom_floor");
    expect(map.get(26)).toBe("hihat_open");
    // Alesis Nitro Pro hi-hat articulations: closed (42), open (46), pedal (44), half-open (23), splash (21)
    expect(map.get(23)).toBe("hihat_closed");
    expect(map.get(21)).toBe("hihat_open");
    expect(notesForPiece(map, "kick")).toEqual([35, 36]);
  });

  it("lists every Nitro Pro XL note in the preset table", () => {
    const notes = Object.values(ALESIS_NITRO_PRO_XL).flat();
    expect(notes).toEqual([36, 38, 40, 42, 46, 44, 48, 50, 45, 47, 43, 58, 49, 55, 57, 51, 53, 59]);
    expect(GM_COMPAT_NOTES.kick).toContain(35);
  });
});

describe("pad learn", () => {
  it("binds a hit, steals the note from the previous piece, and persists it", () => {
    const storage = memoryStorage();
    const pads = new PadMap(storage);
    pads.load();
    expect(pads.pieceFor(36)).toBe("kick");
    pads.learn("snare", 36);
    expect(pads.pieceFor(36)).toBe("snare");
    expect(pads.notesFor("snare")).toContain(36);
    expect(pads.notesFor("kick")).not.toContain(36);
    expect(pads.pieceFor(35)).toBe("kick");

    const saved = JSON.parse(storage.raw ?? "{}") as { preset: string; learned: { note: number; piece: string }[] };
    expect(saved.preset).toBe("alesis-nitro-pro-xl");
    expect(saved.learned).toEqual([{ note: 36, piece: "snare" }]);
    expect(storage.key).toBe(MIDI_MAP_STORAGE_KEY);

    const restored = new PadMap(storage);
    restored.load();
    expect(restored.pieceFor(36)).toBe("snare");
  });

  it("resets to the Nitro Pro XL preset in one step", () => {
    const storage = memoryStorage();
    const pads = new PadMap(storage);
    pads.learn("crash", 36);
    pads.learn("ride", 38);
    pads.reset();
    expect(pads.learned).toEqual([]);
    expect(pads.pieceFor(36)).toBe("kick");
    expect(pads.pieceFor(38)).toBe("snare");
    expect(parseLearned(storage.raw).length).toBe(0);
  });

  it("ignores garbage in storage and duplicate notes keep the latest piece", () => {
    expect(parseLearned("not-json")).toEqual([]);
    expect(parseLearned(JSON.stringify({ learned: [{ note: 36, piece: "nope" }, { note: 12.5, piece: "kick" }] }))).toEqual(
      [],
    );
    const learned = learnNote(learnNote([], "snare", 36), "tom_high", 36);
    expect(learned).toEqual([{ note: 36, piece: "tom_high" }]);
    expect(buildNoteMap(learned).get(36)).toBe("tom_high");
  });
});
