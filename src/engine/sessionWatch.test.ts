import { describe, expect, it } from "vitest";
import { emptyLoop } from "../train/loop";
import { loopShouldRestart, selectionShouldStop, songShouldFinish } from "./sessionWatch";

describe("session watch", () => {
  it("restarts a loop only after the end, and finishes a one-pass chart", () => {
    const marks = { aSec: 0, bSec: 4, enabled: true };
    expect(loopShouldRestart({ marks, position: 3, counting: false, locked: false, playing: true })).toBe(false);
    expect(loopShouldRestart({ marks, position: 4, counting: false, locked: false, playing: true })).toBe(true);
    expect(loopShouldRestart({ marks, position: 4, counting: true, locked: false, playing: true })).toBe(false);
    expect(loopShouldRestart({ marks: emptyLoop(), position: 4, counting: false, locked: false, playing: true })).toBe(false);
    expect(songShouldFinish({
      finished: false,
      counting: false,
      locked: false,
      once: true,
      loopOn: false,
      playing: true,
      now: 10,
      endAt: 9,
    })).toBe(true);
    expect(songShouldFinish({
      finished: false,
      counting: false,
      locked: false,
      once: true,
      loopOn: true,
      playing: true,
      now: 10,
      endAt: 9,
    })).toBe(false);
  });

  it("stops silently at the end of a marked passage when Loop is off, and yields to Loop when enabled", () => {
    const passage = { aSec: 4, bSec: 8, enabled: false };
    expect(selectionShouldStop({ marks: passage, position: 7.9, counting: false, locked: false, playing: true })).toBe(false);
    expect(selectionShouldStop({ marks: passage, position: 8, counting: false, locked: false, playing: true })).toBe(true);
    expect(selectionShouldStop({ marks: passage, position: 8, counting: true, locked: false, playing: true })).toBe(false);
    expect(selectionShouldStop({ marks: passage, position: 8, counting: false, locked: false, playing: false })).toBe(false);
    expect(selectionShouldStop({ marks: emptyLoop(), position: 8, counting: false, locked: false, playing: true })).toBe(false);

    const looping = { aSec: 4, bSec: 8, enabled: true };
    expect(selectionShouldStop({ marks: looping, position: 8, counting: false, locked: false, playing: true })).toBe(false);
    expect(loopShouldRestart({ marks: looping, position: 8, counting: false, locked: false, playing: true })).toBe(true);
  });
});
