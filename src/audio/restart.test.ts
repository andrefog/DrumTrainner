import { describe, expect, it } from "vitest";
import { nextTransport, restartFileSec } from "./restart";

describe("play after stop", () => {
  it("pauses a running transport and resumes a paused one", () => {
    const marks = { aSec: 4, bSec: 8, enabled: true };
    expect(nextTransport("playing", marks)).toEqual({ action: "pause" });
    expect(nextTransport("paused", marks)).toEqual({ action: "resume" });
  });

  it("restarts from the beginning after stop, or from the loop when it is on", () => {
    expect(nextTransport("stopped", { aSec: null, bSec: null, enabled: false })).toEqual({ action: "restart", atSec: 0 });
    expect(restartFileSec({ aSec: 8, bSec: 2, enabled: true })).toBe(2);
    expect(nextTransport("stopped", { aSec: 8, bSec: 2, enabled: true })).toEqual({ action: "restart", atSec: 2 });
    expect(restartFileSec({ aSec: 1, bSec: 1.1, enabled: true })).toBe(0);
  });
});
