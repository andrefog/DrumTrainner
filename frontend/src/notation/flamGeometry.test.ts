import { describe, expect, it } from "vitest";
import { groupBeamsByBeat } from "./beamGroups";
import { computeFlamGraceGeometry, flamGraceHasSlashAndSlur, FLAM_GRACE_OFFSET_PX, FLAM_GRACE_RADIUS_RATIO } from "./flamGeometry";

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
