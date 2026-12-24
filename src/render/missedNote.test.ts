import { describe, expect, it } from "vitest";
import { getHighwayMetrics } from "./arcadePads";
import {
  DIMMED_MAX_DEPTH_T,
  MISSED_MAX_DEPTH_T,
  melodicsHitX,
  missedRunoff2D,
  missedRunoff3D,
} from "./missedNote";

describe("missed note runoff (3D)", () => {
  it("keeps missed notes visible past the bottom of the track and fades them smoothly", () => {
    const atEdge = missedRunoff3D(1.0, true, false);
    expect(atEdge).toEqual({ visible: true, alpha: 1, pastTrack: false });

    const pastEdge = missedRunoff3D(1.04, true, false);
    expect(pastEdge.visible).toBe(true);
    expect(pastEdge.pastTrack).toBe(true);
    expect(pastEdge.alpha).toBe(1);

    const fading = missedRunoff3D(1.1, true, false);
    expect(fading.visible).toBe(true);
    expect(fading.pastTrack).toBe(true);
    expect(fading.alpha).toBeGreaterThan(0);
    expect(fading.alpha).toBeLessThan(1);

    const gone = missedRunoff3D(MISSED_MAX_DEPTH_T + 0.01, true, false);
    expect(gone.visible).toBe(false);
  });

  it("stops dimmed (disabled-piece) notes at the track end without falling past", () => {
    expect(missedRunoff3D(0.85, false, true).visible).toBe(true);
    expect(missedRunoff3D(DIMMED_MAX_DEPTH_T + 0.01, false, true).visible).toBe(false);
  });

  it("leaves visible canvas space below the 3D track bottom for missed-note runoff", () => {
    const metrics = getHighwayMetrics(1000, 600, 5);
    expect(metrics.bottomY).toBeLessThan(600 * 0.9);
    expect(metrics.lerpY(1.04)).toBeGreaterThan(metrics.bottomY);
    expect(metrics.lerpY(1.04)).toBeLessThan(600);
  });
});

describe("missed note runoff (2D)", () => {
  it("reserves a left runoff gutter and keeps missed notes moving past hitX", () => {
    const hitX = melodicsHitX(900);
    expect(hitX).toBeGreaterThanOrEqual(76);

    const pastHit = missedRunoff2D(hitX * 0.5, hitX, true, false);
    expect(pastHit.visible).toBe(true);
    expect(pastHit.pastTrack).toBe(true);
    expect(pastHit.alpha).toBe(1);

    const fading = missedRunoff2D(12, hitX, true, false);
    expect(fading.visible).toBe(true);
    expect(fading.alpha).toBeGreaterThan(0);
    expect(fading.alpha).toBeLessThan(1);

    expect(missedRunoff2D(3, hitX, true, false).visible).toBe(false);
    expect(missedRunoff2D(hitX - 15, hitX, false, true).visible).toBe(false);
  });
});
