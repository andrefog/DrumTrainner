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

  it("expands measure width so consecutive 16th-note hi-hat flams never overlap and keep a visible slur", () => {
    const notes = [0, 0.25, 0.5, 0.75].map((t) => ({
      t,
      piece: "hihat_closed",
      graceHand: "L",
    }));
    const width = measureWidthForNotes(notes, 4);
    expect(width).toBeGreaterThan(360);
    const mainRadius = 5.5;
    for (let i = 0; i < notes.length; i++) {
      const currX = noteX(notes[i]!.t, 4, width);
      const geom = computeFlamGraceGeometry(currX, 54.5, mainRadius, { cymbal: true });
      expect(currX - geom.graceX).toBeGreaterThanOrEqual(8);
      expect(currX - geom.graceX).toBeLessThanOrEqual(10);
      expect(flamGraceHasSlashAndSlur(geom)).toBe(true);
      // Cymbal slur must dip well below the X noteheads to stay clearly visible.
      expect(geom.slur.cy - geom.mainY).toBeGreaterThan(10);
      // Grace mini-x must stay clearly separated left of its own main cymbal X (half-width 4.2).
      expect(geom.graceX + geom.graceRx * 0.74).toBeLessThan(currX - 4.2);
      if (i > 0) {
        const prevX = noteX(notes[i - 1]!.t, 4, width);
        // Grace notehead and slash must remain strictly to the right of the previous notehead.
        expect(geom.graceX - geom.graceRx).toBeGreaterThan(prevX + mainRadius);
        expect(geom.slash.x1).toBeGreaterThan(prevX + mainRadius);
      }
    }
  });

  it("keeps standard measure width unchanged when a measure has no flams or only sparse quarter-note flams", () => {
    const noFlams = [0, 0.5, 1, 1.5].map((t) => ({ t, piece: "hihat_closed" }));
    expect(measureWidthForNotes(noFlams, 4)).toBe(200);
    const sparseFlam = [
      { t: 0, piece: "hihat_closed" },
      { t: 1, piece: "snare", graceHand: "R" },
      { t: 2, piece: "hihat_closed" },
      { t: 3, piece: "snare" },
    ];
    expect(measureWidthForNotes(sparseFlam, 4)).toBe(200);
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
