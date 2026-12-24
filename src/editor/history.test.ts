import { describe, expect, it } from "vitest";
import {
  canRedo,
  canUndo,
  pushHistory,
  redoHistory,
  replacePresent,
  seedHistory,
  undoHistory,
} from "./history";

describe("undo history", () => {
  it("undoes, redoes, and drops the future when a new edit arrives", () => {
    let history = seedHistory(0);
    history = pushHistory(history, 1);
    history = pushHistory(history, 2);
    history = undoHistory(history);
    expect(history.present).toBe(1);
    expect(canUndo(history)).toBe(true);
    expect(canRedo(history)).toBe(true);
    history = undoHistory(history);
    expect(history.present).toBe(0);
    expect(undoHistory(history)).toBe(history);
    history = redoHistory(history);
    expect(history.present).toBe(1);
    history = pushHistory(history, 9);
    expect(history.present).toBe(9);
    expect(history.future).toEqual([]);
    expect(canRedo(history)).toBe(false);
  });

  it("ignores a no-op push and keeps the drag on one undo step", () => {
    let history = pushHistory(seedHistory("a"), "b");
    expect(pushHistory(history, history.present)).toBe(history);
    history = replacePresent(history, "c");
    expect(history.past).toEqual(["a"]);
    expect(history.present).toBe("c");
    expect(undoHistory(history).present).toBe("a");
  });

  it("forgets snapshots past the limit", () => {
    let history = seedHistory(0);
    for (let value = 1; value <= 90; value++) history = pushHistory(history, value);
    expect(history.present).toBe(90);
    expect(history.past).toHaveLength(80);
    expect(history.past[0]).toBe(10);
  });
});
