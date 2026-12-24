import { describe, expect, it } from "vitest";
import { INFANTIL_BED_DROP, highwayFrame, trackPad } from "./highwayFrame";

describe("highway frame", () => {
  it("keeps a 3-lane road near 80% of the width at the hit line", () => {
    const frame = highwayFrame(1000, 600, 3);
    const width = frame.xAt(frame.hitY, 1) - frame.xAt(frame.hitY, 0);
    expect(width / 1000).toBeGreaterThan(0.78);
    expect(width / 1000).toBeLessThan(0.84);
  });
});

describe("track pad", () => {
  it("lies on the lane, fills most of it, and stays above the front edge", () => {
    const frame = highwayFrame(1000, 600, 3, INFANTIL_BED_DROP);
    const pad = trackPad(frame, 0, 3, 0);
    const laneW = frame.xAt(frame.hitY, 1 / 3) - frame.xAt(frame.hitY, 0);
    const nearW = pad.nearRight.x - pad.nearLeft.x;
    const farW = pad.farRight.x - pad.farLeft.x;
    expect(nearW / laneW).toBeGreaterThan(0.8);
    expect(nearW / laneW).toBeLessThan(0.9);
    expect(farW).toBeLessThan(nearW);
    expect(pad.nearY - pad.farY).toBeGreaterThan(36);
    expect(pad.lipY - pad.nearY).toBeGreaterThan(14);
    expect(pad.farY).toBeLessThan(frame.hitY);
    expect(pad.nearY).toBeGreaterThan(frame.hitY);
    expect(pad.lipY).toBeLessThanOrEqual(frame.bedBottom - 2);
    expect(pad.lipLeft.y).toBeLessThanOrEqual(frame.bedBottom - 2);
  });

  it("sinks without leaving the lane", () => {
    const frame = highwayFrame(1000, 600, 3, INFANTIL_BED_DROP);
    const sunk = trackPad(frame, 1, 3, 1);
    expect(sunk.farY).toBeGreaterThan(trackPad(frame, 1, 3, 0).farY);
    expect(sunk.lipY).toBeLessThanOrEqual(frame.bedBottom - 2);
  });
});
