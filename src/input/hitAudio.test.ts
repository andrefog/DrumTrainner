import { describe, expect, it, vi } from "vitest";
import type { AudioClock } from "../audio/AudioClock";
import type { Synth } from "../audio/Synth";
import { HitJudge } from "../judge/HitJudge";
import { ScoreLoop } from "../score/ScoreLoop";
import { shouldPlayHitSound } from "./hitAudio";

describe("hit audio routing (MIDI vs non-MIDI controllers)", () => {
  it("silences app synth for MIDI hits and keeps synth active for keyboard, gamepad, and pointer", () => {
    expect(shouldPlayHitSound("midi", true)).toBe(false);
    expect(shouldPlayHitSound("midi", false)).toBe(false);
    expect(shouldPlayHitSound("keyboard", true)).toBe(true);
    expect(shouldPlayHitSound("gamepad", true)).toBe(true);
    expect(shouldPlayHitSound("pointer", true)).toBe(true);
    expect(shouldPlayHitSound("keyboard", false)).toBe(false);
    expect(shouldPlayHitSound("gamepad", false)).toBe(false);
  });

  it("HitJudge suppresses synth.hit for MIDI input while playing synth for keyboard/gamepad/pointer", () => {
    const synthHit = vi.fn();
    const clock = {
      beatsPerBar: 4,
      hitSound: true,
      playing: false,
      paused: false,
      now: () => 1.0,
    } as unknown as AudioClock;
    const synth = { hit: synthHit } as unknown as Synth;
    const loop = new ScoreLoop(clock, synth);
    const judge = new HitJudge(clock, synth, loop);

    judge.registerInput("snare", 100, "midi");
    expect(synthHit).not.toHaveBeenCalled();

    judge.registerInput("snare", 110, "keyboard");
    expect(synthHit).toHaveBeenCalledTimes(1);

    judge.registerInput("kick", 110, "gamepad");
    expect(synthHit).toHaveBeenCalledTimes(2);

    judge.registerInput("crash", 110, "pointer");
    expect(synthHit).toHaveBeenCalledTimes(3);
  });
});
