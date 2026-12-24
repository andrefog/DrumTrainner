import { describe, expect, it } from "vitest";
import {
  addNote,
  canRedo,
  canUndo,
  commitChart,
  duplicateBar,
  findNote,
  redoChart,
  removeNote,
  seedEditorHistory,
  undoChart,
} from "./editorOps";
import { emptyChart } from "./types";

describe("editor operations", () => {
  it("adds and removes notes, duplicates a bar, and supports undo/redo", () => {
    let chart = emptyChart("Ops");
    chart = addNote(chart, 0, 0, "kick", 110);
    chart = addNote(chart, 0, 4, "snare", 100);
    expect(findNote(chart, 0, 0, "kick")).toBeTruthy();
    expect(findNote(chart, 0, 4, "snare")).toBeTruthy();

    chart = removeNote(chart, 0, 4, "snare");
    expect(findNote(chart, 0, 4, "snare")).toBeUndefined();

    chart = addNote(chart, 0, 4, "snare", 100);
    chart = duplicateBar(chart, 0);
    expect(findNote(chart, 1, 0, "kick")).toBeTruthy();
    expect(findNote(chart, 1, 4, "snare")).toBeTruthy();

    let history = seedEditorHistory(emptyChart("Hist"));
    history = commitChart(history, addNote(history.present, 0, 0, "kick"));
    expect(canUndo(history)).toBe(true);
    history = undoChart(history);
    expect(findNote(history.present, 0, 0, "kick")).toBeUndefined();
    expect(canRedo(history)).toBe(true);
    history = redoChart(history);
    expect(findNote(history.present, 0, 0, "kick")).toBeTruthy();
  });
});
