import { describe, expect, it } from "vitest";
import { parseSong } from "./validate";

const minimal = {
  version: 1,
  title: "Teste",
  artist: "Banda",
  resolution: 480,
  offsetMs: 0,
  tempo: [{ tick: 0, bpm: 100 }],
  notes: [{ tick: 480, lane: "Caixa", velocity: 90 }],
};

describe("parseSong", () => {
  it("accepts a tick note, fills time, and accepts Portuguese lane names", () => {
    const parsed = parseSong(minimal);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.song.notes[0]).toMatchObject({ lane: "snare", tick: 480, velocity: 90 });
    expect(parsed.song.notes[0].time).toBeCloseTo(0.6, 5);
    expect(parsed.song.timeSignatures[0]).toEqual({ tick: 0, numerator: 4, denominator: 4 });
  });

  it("rejects an unknown lane and a missing tempo map", () => {
    const lane = parseSong({ ...minimal, notes: [{ tick: 0, lane: "cowbell", velocity: 10 }] });
    expect(lane.ok).toBe(false);
    const tempo = parseSong({ ...minimal, tempo: [] });
    expect(tempo.ok).toBe(false);
  });

  it("refuses the legacy player score instead of treating piece ids as lanes", () => {
    const legacy = parseSong({
      version: 1,
      title: "antigo",
      bpm: 100,
      notes: [{ bar: 0, t: 0, piece: "kick", vel: 100 }],
    });
    expect(legacy.ok).toBe(false);
    if (legacy.ok) return;
    expect(legacy.errors[0]).toMatch(/score antigo/);
  });
});
