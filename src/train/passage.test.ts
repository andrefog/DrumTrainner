import { describe, expect, it } from "vitest";
import { barsToSeconds } from "./passage";

describe("sheet passage", () => {
  it("turns a dragged bar range into a loop span that includes the last bar", () => {
    expect(barsToSeconds(2, 0, 120, 4)).toEqual({ aSec: 0, bSec: 6 });
    expect(barsToSeconds(1, 1, 100, 4)).toEqual({ aSec: 2.4, bSec: 4.8 });
  });
});
