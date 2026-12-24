import { describe, expect, it } from "vitest";
import { DEFAULT_STEM_MUTE } from "./stemCatalog";
import { routedGain, StemRouter } from "./stemRouting";
import { planStemStart } from "./stemSync";

describe("stem routing", () => {
  it("silences a muted or unsoloed stem and keeps the chosen volume", () => {
    const router = new StemRouter(DEFAULT_STEM_MUTE);
    expect(router.gainFor("drums")).toBe(0);
    expect(router.gainFor("bass")).toBe(1);
    router.setVolume("bass", 0.4);
    expect(routedGain("bass", router.controls())).toBe(0.4);
    router.setSolo("vocals");
    expect(router.gainFor("bass")).toBe(0);
    expect(router.gainFor("vocals")).toBe(1);
    router.setFullMix(true, true);
    expect(router.gainFor("vocals")).toBe(0);
  });
});

describe("stem sync plan", () => {
  it("places the buffer on the transport beat and refuses a start past the file", () => {
    const plan = planStemStart({
      filePos: 1.5,
      rate: 1,
      audioNow: 10,
      beatTime: 12,
      durations: [20],
      stretchReady: true,
    });
    expect(plan.error).toBeNull();
    expect(plan.offsetSec).toBe(1.5);
    expect(plan.when).toBeGreaterThanOrEqual(12);
    expect(planStemStart({
      filePos: 30,
      rate: 1,
      audioNow: 0,
      beatTime: 1,
      durations: [8],
      stretchReady: true,
    }).error).toBe("past-end");
    expect(planStemStart({
      filePos: 0,
      rate: 0.5,
      audioNow: 0,
      beatTime: 1,
      durations: [8],
      stretchReady: false,
    }).error).toBe("stretching");
  });
});
