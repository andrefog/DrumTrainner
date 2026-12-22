import { describe, expect, it } from "vitest";
import { groupBeamsByBeat } from "./beamGroups";
import { noteX } from "./geometry";
import {
  computeFlamGraceGeometry,
  flamGraceHasSlashAndSlur,
  FLAM_GRACE_OFFSET_PX,
  FLAM_GRACE_RADIUS_RATIO,
  measureWidthForNotes,
} from "./flamGeometry";

describe("flam grace geometry", () => {
  it("places a smaller grace note left of the main notehead with slash and slur", () => {
    const geometry = computeFlamGraceGeometry(80, 40, 6.2);
    expect(geometry.graceX).toBeCloseTo(80 - FLAM_GRACE_OFFSET_PX, 5);
    expect(geometry.graceY).toBe(40);
    expect(geometry.graceRx / 6.2).toBeCloseTo(FLAM_GRACE_RADIUS_RATIO, 5);
    expect(geometry.graceRx).toBeGreaterThanOrEqual(6.2 * 0.55);
    expect(geometry.graceRx).toBeLessThanOrEqual(6.2 * 0.6);
    expect(flamGraceHasSlashAndSlur(geometry)).toBe(true);
    expect(geometry.slash.x2).toBeGreaterThan(geometry.slash.x1);
    expect(geometry.slur.cx).toBeGreaterThan(geometry.graceX);
    expect(geometry.slur.cx).toBeLessThan(geometry.mainX);
  });

  it("expands measure width so consecutive 16th-note flams never overlap neighboring notes", () => {
    const notes = [0, 0.25, 0.5, 0.75].map((t) => ({
      t,
      piece: "hihat_closed",
      graceHand: "L",
    }));
    const width = measureWidthForNotes(notes, 4);
    expect(width).toBeGreaterThan(360);
    const mainRadius = 5.8;
    for (let i = 1; i < notes.length; i++) {
      const prevX = noteX(notes[i - 1]!.t, 4, width);
      const currX = noteX(notes[i]!.t, 4, width);
      const geom = computeFlamGraceGeometry(currX, 66.5, mainRadius);
      // Grace notehead and slash must remain strictly to the right of the previous notehead/stem.
      expect(geom.graceX - geom.graceRx).toBeGreaterThan(prevX + mainRadius);
      expect(geom.slash.x1).toBeGreaterThan(prevX + mainRadius);
      // Grace notehead must stay separated left of its own main notehead.
      expect(geom.graceX + geom.graceRx * 0.85).toBeLessThan(currX - 4.8);
    }
  });

  it("keeps standard measure width unchanged when a measure has no flams", () => {
    const notes = [0, 0.5, 1, 1.5].map((t) => ({ t, piece: "hihat_closed" }));
    expect(measureWidthForNotes(notes, 4)).toBe(200);
  });
});

describe("beam grouping", () => {
  it("groups eighth and sixteenth notes by beat", () => {
    const notes = [0, 0.25, 0.5, 0.75, 1, 1.5].map((t) => ({
      t,
      voice: "hihat_closed",
      x: t * 20,
      stemX: t * 20 + 6,
      stemTop: 10,
      stemDown: false,
    }));
    const groups = groupBeamsByBeat(notes, 4);
    expect(groups).toHaveLength(2);
    expect(groups[0]?.notes.map((note) => note.t)).toEqual([0, 0.25, 0.5, 0.75]);
    expect(groups[0]?.levels).toBe(2);
    expect(groups[1]?.notes.map((note) => note.t)).toEqual([1, 1.5]);
    expect(groups[1]?.levels).toBe(1);
  });
});
