import { describe, expect, it } from "vitest";
import type { AudioClock } from "../audio/AudioClock";
import type { Synth } from "../audio/Synth";
import { ScoreLoop } from "../score/ScoreLoop";
import type { Score } from "../types/score";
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

function score(piece: Score["notes"][number]["piece"]): Score {
  return {
    version: 1,
    title: "Chimbal",
    bpm: 120,
    timeSignature: [4, 4],
    audio: { drums: null, backing: null },
    sections: [{ id: "a", name: "A", startBar: 0, barCount: 1, kind: "groove" }],
    notes: [{ bar: 0, t: 0, piece, vel: 100 }],
  };
}

function play(piece: Score["notes"][number]["piece"], hit: Score["notes"][number]["piece"]) {
  const clock = clockAt(0.02);
  const loop = new ScoreLoop(clock, {} as Synth);
  loop.load(score(piece), true);
  loop.ensureFuture(0);
  const judge = new HitJudge(clock, {} as Synth, loop);
  judge.registerInput(hit, 100);
  return { judge, hit: loop.active[0]?.hit === true };
}

describe("hi-hat gestures", () => {
  it("does not let a closed stick hit satisfy a pedal chick", () => {
    const closedOnPedal = play("hihat_pedal", "hihat_closed");
    expect(closedOnPedal.hit).toBe(false);
    expect(closedOnPedal.judge.perfect).toBe(0);

    const pedalOnClosed = play("hihat_closed", "hihat_pedal");
    expect(pedalOnClosed.hit).toBe(false);
    expect(pedalOnClosed.judge.perfect).toBe(0);
  });

  it("scores each gesture only against itself", () => {
    expect(play("hihat_closed", "hihat_closed").hit).toBe(true);
    expect(play("hihat_open", "hihat_open").hit).toBe(true);
    expect(play("hihat_pedal", "hihat_pedal").judge.perfect).toBe(1);
    expect(play("hihat_open", "hihat_closed").hit).toBe(false);
  });
});
