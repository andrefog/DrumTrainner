import { describe, expect, it } from "vitest";
import { gmLane } from "../import/drumMap";
import { LANES } from "./types";
import { laneMidiNote, laneToPiece } from "./lanes";

describe("lane MIDI notes", () => {
  it("exports a General MIDI note the importer places back on the same lane", () => {
    for (const lane of LANES) {
      expect(gmLane(laneMidiNote(lane))?.lane).toBe(lane);
    }
    expect(laneMidiNote("hihat", { open: true })).toBe(46);
    expect(laneMidiNote("hihat", { pedal: true })).toBe(44);
    expect(gmLane(46)?.flags?.open).toBe(true);
    expect(gmLane(44)?.flags?.pedal).toBe(true);
    expect(laneToPiece("hihat")).toBe("hihat_closed");
    expect(laneToPiece("hihat", { open: true })).toBe("hihat_open");
    expect(laneToPiece("hihat", { pedal: true })).toBe("hihat_pedal");
  });
});
