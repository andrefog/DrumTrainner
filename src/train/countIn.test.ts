import { describe, expect, it } from "vitest";
import {
  countInBeatsPerBar,
  countInClicks,
  countInDownbeat,
  countInLabelAt,
  countInSpanBeats,
  scheduleCountIn,
  type CountInView,
} from "./countIn";
import { countInOpacity, countInPose } from "./countInPose";

describe("count-in pattern", () => {
  it("counts a 4/4 classic as two slow clicks then 1 2 3 4", () => {
    expect(countInSpanBeats(4, "classic")).toBe(8);
    expect(countInClicks(4, "classic").map((click) => [click.beat, click.label])).toEqual([
      [0, "1 ..."],
      [2, "2 ..."],
      [4, "1"],
      [5, "2"],
      [6, "3"],
      [7, "4!"],
    ]);
  });

  it("counts a 3/4 classic as one slow click then 1 2 3", () => {
    expect(countInSpanBeats(3, "classic")).toBe(6);
    expect(countInClicks(3, "classic").map((click) => click.label)).toEqual(["1 ...", "1", "2", "3!"]);
    expect(countInClicks(3, "classic").map((click) => click.beat)).toEqual([0, 3, 4, 5]);
  });

  it("uses one bar of quarters for the simple style and nothing when it is off", () => {
    expect(countInClicks(4, "simple").map((click) => click.label)).toEqual(["1", "2", "3", "4!"]);
    expect(countInSpanBeats(4, "simple")).toBe(4);
    expect(countInClicks(4, "off")).toEqual([]);
    expect(countInSpanBeats(4, "off")).toBe(0);
  });

  it("puts clicks on the odd beats of an even meter and only beat 1 of an odd meter", () => {
    expect(countInClicks(2, "classic").map((click) => click.label)).toEqual(["1 ...", "1", "2!"]);
    expect(countInClicks(6, "classic").slice(0, 3).map((click) => click.beat)).toEqual([0, 2, 4]);
    expect(countInClicks(5, "classic")[0]).toMatchObject({ beat: 0, label: "1 ..." });
    expect(countInBeatsPerBar(Number.NaN)).toBe(4);
  });

  it("schedules AudioContext times from the pattern and shows the label until the downbeat", () => {
    const clicks = scheduleCountIn(countInClicks(4, "classic"), 10, 0.5);
    expect(clicks.map((click) => click.when)).toEqual([10, 11, 12, 12.5, 13, 13.5]);
    const view = viewFrom(clicks, 10, 0.5, 8, 4);
    expect(countInDownbeat(8, 10, 0.5)).toBe(14);
    expect(countInLabelAt(10, view)).toBe("1 ...");
    expect(countInLabelAt(11.2, view)).toBe("2 ...");
    expect(countInLabelAt(13.5, view)).toBe("4!");
    expect(countInLabelAt(14, view)).toBeNull();
    expect(countInLabelAt(9.9, view)).toBeNull();
  });
});

describe("count-in pose", () => {
  const view = viewFrom(scheduleCountIn(countInClicks(4, "classic"), 10, 0.5), 10, 0.5, 8, 4);

  it("clicks the sticks together on a scheduled click and raises them between clicks", () => {
    expect(countInPose(10, view).closure).toBeCloseTo(1, 5);
    expect(countInPose(11, view).closure).toBeCloseTo(1, 5);
    expect(countInPose(10.4, view).closure).toBe(0);
    expect(countInPose(10, view).label).toBe("1 ...");
  });

  it("headbangs only around the final click", () => {
    expect(countInPose(10.1, view).headbang).toBe(0);
    expect(countInPose(13.5, view).headbang).toBeCloseTo(0, 1);
    const mid = 13.5 + 0.5 * 0.55 * 0.5;
    expect(countInPose(mid, view).headbang).toBeGreaterThan(0.9);
  });

  it("stays opaque through the slow bar and fades across the last beats of bar 2", () => {
    expect(countInOpacity(0, 8, 4)).toBe(1);
    expect(countInOpacity(5, 8, 4)).toBe(1);
    expect(countInOpacity(7, 8, 4)).toBeCloseTo(0.5, 5);
    expect(countInOpacity(8, 8, 4)).toBe(0);
    expect(countInPose(13.5, view).opacity).toBeCloseTo(0.5, 5);
    expect(countInPose(14, view).opacity).toBe(0);
  });
});

function viewFrom(
  clicks: CountInView["clicks"],
  origin: number,
  beatSec: number,
  spanBeats: number,
  beatsPerBar: number,
): CountInView {
  return {
    clicks,
    origin,
    beatSec,
    downbeat: origin + spanBeats * beatSec,
    spanBeats,
    beatsPerBar,
    style: "classic",
  };
}
