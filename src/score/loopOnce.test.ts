import { describe, expect, it } from "vitest";
import { AudioClock } from "../audio/AudioClock";
import type { Synth } from "../audio/Synth";
import type { Score } from "../types/score";
import { ScoreLoop } from "./ScoreLoop";

const score: Score = {
  version: 1,
  title: "Uma nota",
  bpm: 100,
  timeSignature: [4, 4],
  audio: { drums: null, backing: null },
  sections: [{ id: "a", name: "A", startBar: 0, barCount: 1, kind: "groove" }],
  notes: [{ bar: 0, t: 0, piece: "kick", vel: 100 }],
};

function loop(once: boolean): ScoreLoop {
  const clock = new AudioClock();
  clock.beatsPerBar = 4;
  const queue = new ScoreLoop(clock, {} as Synth);
  queue.load(score, once);
  return queue;
}

describe("ScoreLoop", () => {
  it("keeps repeating a preset and plays an imported chart once", () => {
    const preset = loop(false);
    preset.ensureFuture(0);
    expect(preset.active).toHaveLength(7);

    const chart = loop(true);
    chart.ensureFuture(0);
    expect(chart.active).toHaveLength(1);

    const leadIn = loop(true);
    leadIn.ensureFuture(-2);
    expect(leadIn.active).toHaveLength(1);
    expect(leadIn.active.every((note) => note.absBar >= 0)).toBe(true);
  });
});
