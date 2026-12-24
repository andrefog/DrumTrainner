import { describe, expect, it } from "vitest";
import { addBar, clearBar, copyBar, duplicateBar, pasteBar, removeBar } from "./bars";
import { barWidthTicks } from "./meter";
import { paintCell } from "./notes";
import { createExercise } from "./templates";
import { stepTicks, type EditorDoc } from "./types";

function blank(bars = 2): EditorDoc {
  return createExercise({
    title: "Compassos",
    artist: "",
    bpm: 100,
    numerator: 4,
    denominator: 4,
    bars,
    template: "blank",
  });
}

describe("bar tools", () => {
  const step = stepTicks(480, "quarter");

  it("copies, pastes over the old notes, and clears a bar", () => {
    let doc = blank();
    doc = { ...doc, song: paintCell(doc.song, "kick", 0, step, "add") };
    doc = { ...doc, song: paintCell(doc.song, "snare", barWidthTicks(doc.song), step, "add") };
    const clip = copyBar(doc, 0);
    expect(clip.notes.map((note) => note.tick)).toEqual([0]);
    const pasted = pasteBar(doc, 1, clip);
    expect(pasted.song.notes.map((note) => note.tick)).toEqual([0, barWidthTicks(doc.song)]);
    expect(pasted.song.notes.every((note) => note.lane === "kick")).toBe(true);
    const cleared = clearBar(pasted, 0);
    expect(cleared.song.notes.map((note) => note.tick)).toEqual([barWidthTicks(doc.song)]);
  });

  it("duplicates a bar and shifts the notes that followed it", () => {
    let doc = blank();
    const width = barWidthTicks(doc.song);
    doc = { ...doc, song: paintCell(doc.song, "kick", 0, step, "add") };
    doc = { ...doc, song: paintCell(doc.song, "snare", width, step, "add") };
    const duplicated = duplicateBar(doc, 0);
    expect(duplicated.barCount).toBe(3);
    expect(duplicated.song.notes.map((note) => ({ tick: note.tick, lane: note.lane }))).toEqual([
      { tick: 0, lane: "kick" },
      { tick: width, lane: "kick" },
      { tick: width * 2, lane: "snare" },
    ]);
  });

  it("inserts and removes bars, including a section that lived in the removed bar", () => {
    let doc = blank(1);
    const width = barWidthTicks(doc.song);
    doc = {
      ...doc,
      song: {
        ...paintCell(doc.song, "kick", 0, step, "add"),
        sections: [
          { tick: 0, name: "A" },
          { tick: width, name: "B" },
        ],
        tempo: [
          { tick: 0, bpm: 100 },
          { tick: width, bpm: 80 },
        ],
      },
    };
    const added = addBar(doc, 0);
    expect(added.barCount).toBe(2);
    expect(added.song.notes.map((note) => note.tick)).toEqual([width]);
    expect(added.song.tempo.map((event) => event.tick)).toEqual([0, width * 2]);
    expect(added.song.sections?.map((section) => section.tick)).toEqual([width, width * 2]);
    const removed = removeBar(added, 1);
    expect(removed.barCount).toBe(1);
    expect(removed.song.notes).toHaveLength(0);
    expect(removed.song.sections?.map((section) => section.name)).toEqual(["B"]);
    expect(removed.song.tempo).toEqual([
      { tick: 0, bpm: 100 },
      { tick: width, bpm: 80 },
    ]);
    expect(removeBar(removed, 0)).toBe(removed);
  });
});
