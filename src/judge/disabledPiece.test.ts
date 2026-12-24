import { describe, expect, it } from "vitest";
import type { AudioClock } from "../audio/AudioClock";
import type { Synth } from "../audio/Synth";
import { ScoreLoop } from "../score/ScoreLoop";
import type { PieceId, Score } from "../types/score";
import { HitJudge } from "./HitJudge";

function clockAt(at: number): AudioClock {
  return {
    beatsPerBar: 4,
    hitSound: false,
    playing: true,
    paused: false,
    playbackRate: 1,
    beatDuration: () => 0.5,
    timeForBeat: (beat: number) => beat * 0.5,
    effectiveNow: () => at,
    effectiveBeat: () => at / 0.5,
  } as AudioClock;
}

function chart(piece: PieceId, t: number): Score {
  return {
    version: 1,
    title: "Uma peça",
    bpm: 120,
    timeSignature: [4, 4],
    audio: { drums: null, backing: null },
    sections: [{ id: "a", name: "A", startBar: 0, barCount: 1, kind: "groove" }],
    notes: [{ bar: 0, t, piece, vel: 100 }],
  };
}

function judgeFor(score: Score, at: number, enabled: readonly PieceId[]) {
  const clock = clockAt(at);
  const loop = new ScoreLoop(clock, {} as Synth);
  loop.load(score, true);
  loop.ensureFuture(0);
  const judge = new HitJudge(clock, {} as Synth, loop);
  judge.enabled = new Set(enabled);
  return { judge, loop };
}

describe("disabled pieces", () => {
  it("scores an enabled piece and ignores a hit on a disabled one", () => {
    const { judge, loop } = judgeFor(
      {
        version: 1,
        title: "Duas peças",
        bpm: 120,
        timeSignature: [4, 4],
        audio: { drums: null, backing: null },
        sections: [{ id: "a", name: "A", startBar: 0, barCount: 1, kind: "groove" }],
        notes: [
          { bar: 0, t: 0, piece: "kick", vel: 100 },
          { bar: 0, t: 1, piece: "snare", vel: 100 },
        ],
      },
      0.02,
      ["kick"],
    );

    judge.registerInput("snare", 110);
    expect(judge.score).toBe(0);
    expect(judge.miss).toBe(0);
    expect(loop.active.find((note) => note.piece === "snare")?.hit).toBe(false);

    judge.registerInput("kick", 110);
    expect(judge.perfect).toBe(1);
    expect(judge.score).toBe(100);
    expect(judge.miss).toBe(0);
    expect(loop.active.find((note) => note.piece === "kick")?.hit).toBe(true);
  });

  it("does not mark a disabled note as a miss, even after the piece is turned back on", () => {
    const { judge, loop } = judgeFor(chart("snare", 1), 0.7, ["kick"]);
    const note = loop.active.find((item) => item.piece === "snare");
    expect(note).toBeTruthy();

    judge.scanMisses();
    expect(judge.miss).toBe(0);
    expect(note?.missed).toBe(false);
    expect(note?.hit).toBe(false);
    expect(note?.ignored).toBe(true);

    judge.enabled = new Set(["kick", "snare"]);
    judge.scanMisses();
    expect(judge.miss).toBe(0);
    expect(note?.missed).toBe(false);
  });

  it("still counts a miss for an enabled piece that was not played", () => {
    const { judge, loop } = judgeFor(chart("kick", 0), 0.2, ["kick"]);
    judge.scanMisses();
    expect(judge.miss).toBe(1);
    expect(loop.active[0]?.missed).toBe(true);
    expect(loop.active[0]?.ignored).toBeFalsy();
  });
});
