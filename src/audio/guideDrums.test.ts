import { describe, expect, it } from "vitest";
import { drumBedOf, guideDrumPlan } from "./guideDrums";

describe("guide versus the recorded drums", () => {
  it("opens the drum stem when the guide is on and closes it when the guide is off", () => {
    expect(guideDrumPlan({ guide: true, bed: "separated", kitSuspended: false })).toEqual({
      stemMuted: false,
      midiGuide: false,
      offerSeparation: false,
    });
    expect(guideDrumPlan({ guide: false, bed: "separated", kitSuspended: false })).toEqual({
      stemMuted: true,
      midiGuide: false,
      offerSeparation: false,
    });
  });

  it("does not pretend a full mix lost its drums", () => {
    const off = guideDrumPlan({ guide: false, bed: "full-mix", kitSuspended: false });
    expect(off.stemMuted).toBeNull();
    expect(off.midiGuide).toBe(false);
    expect(off.offerSeparation).toBe(true);
    expect(guideDrumPlan({ guide: true, bed: "full-mix", kitSuspended: false }).midiGuide).toBe(true);
  });

  it("keeps a partial kit on MIDI and does not reopen the stem", () => {
    const plan = guideDrumPlan({ guide: true, bed: "separated", kitSuspended: true });
    expect(plan.stemMuted).toBe(true);
    expect(plan.midiGuide).toBe(true);
    expect(plan.offerSeparation).toBe(false);
  });

  it("names the bed from the listen mode", () => {
    expect(drumBedOf("stems", true, true)).toBe("separated");
    expect(drumBedOf("song", false, true)).toBe("full-mix");
    expect(drumBedOf("none", false, false)).toBe("none");
    expect(drumBedOf("song", true, false)).toBe("none");
  });
});
