import { describe, expect, it } from "vitest";
import type { Note } from "../types/score";
import {
  ALESIS_KIT_COORDS,
  euclideanKitDistance,
  optimizeBiomechanicalSticking,
} from "./biomechanicalSticking";

describe("Viterbi biomechanical sticking optimizer", () => {
  it("maps standard rock groove: hihat -> R, snare -> L, kick & hihat_pedal -> undefined", () => {
    const groove: Note[] = [
      { bar: 0, t: 0, piece: "kick", vel: 118 },
      { bar: 0, t: 0, piece: "hihat_closed", vel: 92 },
      { bar: 0, t: 0.5, piece: "hihat_closed", vel: 78 },
      { bar: 0, t: 1, piece: "hihat_closed", vel: 92 },
      { bar: 0, t: 1, piece: "snare", vel: 116 },
      { bar: 0, t: 1.5, piece: "hihat_closed", vel: 78 },
      { bar: 0, t: 2, piece: "kick", vel: 118 },
      { bar: 0, t: 2, piece: "hihat_closed", vel: 92 },
      { bar: 0, t: 2.5, piece: "hihat_pedal", vel: 75 },
      { bar: 0, t: 3, piece: "hihat_closed", vel: 92 },
      { bar: 0, t: 3, piece: "snare", vel: 116 },
    ];

    const out = optimizeBiomechanicalSticking(groove, { bpm: 120, beatsPerBar: 4 });
    expect(out.filter((n) => n.piece === "kick" || n.piece === "hihat_pedal").every((n) => n.hand === undefined)).toBe(true);
    expect(out.filter((n) => n.piece === "hihat_closed").every((n) => n.hand === "R")).toBe(true);
    expect(out.filter((n) => n.piece === "snare").every((n) => n.hand === "L")).toBe(true);
  });

  it("solves fast descending fill Snare -> Tom 1 -> Tom 2 -> Floor Tom -> Crash without arm crossing", () => {
    const fill: Note[] = [
      { bar: 0, t: 3.0, piece: "snare", vel: 110 },
      { bar: 0, t: 3.25, piece: "tom_high", vel: 110 },
      { bar: 0, t: 3.5, piece: "tom_mid", vel: 112 },
      { bar: 0, t: 3.75, piece: "tom_floor", vel: 116 },
      { bar: 1, t: 0.0, piece: "crash", vel: 122 },
      { bar: 1, t: 0.0, piece: "kick", vel: 122 },
    ];

    const out = optimizeBiomechanicalSticking(fill, { bpm: 120, beatsPerBar: 4 });
    const floor = out.find((n) => n.piece === "tom_floor");
    const crash = out.find((n) => n.piece === "crash");
    const kick = out.find((n) => n.piece === "kick");

    // Floor Tom sits far right (+0.80) -> R avoids unnatural left-arm crossing
    expect(floor?.hand).toBe("R");
    // Immediate 16th-note left Crash (-0.75) right after Floor Tom (+0.80) -> L avoids impossible 1.68-unit teleport by R
    expect(crash?.hand).toBe("L");
    expect(kick?.hand).toBeUndefined();
  });

  it("uses global lookahead on rapid left-to-right transition (Snare -> Floor Tom -> Ride)", () => {
    const transition: Note[] = [
      { bar: 0, t: 0.0, piece: "snare", vel: 110 },
      { bar: 0, t: 0.25, piece: "tom_floor", vel: 114 },
      { bar: 0, t: 0.5, piece: "ride", vel: 100 },
    ];

    const out = optimizeBiomechanicalSticking(transition, { bpm: 120, beatsPerBar: 4 });
    // Lookahead sees Floor Tom & Ride on the far right, so it assigns L to Snare and R to Floor Tom & Ride
    expect(out[0].hand).toBe("L");
    expect(out[1].hand).toBe("R");
    expect(out[2].hand).toBe("R");
  });

  it("exposes normalized Alesis Nitro Pro coordinates and deterministic Euclidean distance", () => {
    expect(ALESIS_KIT_COORDS.hihat_closed.x).toBeLessThan(ALESIS_KIT_COORDS.snare.x);
    expect(ALESIS_KIT_COORDS.snare.x).toBeLessThan(ALESIS_KIT_COORDS.tom_mid.x);
    expect(ALESIS_KIT_COORDS.tom_mid.x).toBeLessThan(ALESIS_KIT_COORDS.tom_floor.x);
    expect(euclideanKitDistance("hihat_closed", "tom_floor")).toBeGreaterThan(1.5);
    expect(euclideanKitDistance("snare", "snare")).toBe(0);
  });
});
