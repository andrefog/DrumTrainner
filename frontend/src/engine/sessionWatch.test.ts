import { describe, expect, it } from "vitest";
import { emptyLoop } from "../train/loop";
import { loopShouldRestart, songShouldFinish } from "./sessionWatch";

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
});
