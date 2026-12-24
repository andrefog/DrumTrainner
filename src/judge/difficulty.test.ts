import { describe, expect, it } from "vitest";
import type { AudioClock } from "../audio/AudioClock";
import type { Synth } from "../audio/Synth";
import { parsePrefs } from "../profiles/prefs";
import { ScoreLoop } from "../score/ScoreLoop";
import type { PieceId, Score } from "../types/score";
import { HitJudge } from "./HitJudge";
import { JUDGE_DIFFICULTIES, JUDGE_DIFFICULTY_IDS, type JudgeDifficultyId } from "./difficulty";

function makeClock(nowSec: number, silentBeforeBeat: number | null = null): AudioClock {
  return {
    beatsPerBar: 4,
    hitSound: false,
    playing: true,
    paused: false,
    playbackRate: 1,
    silentBeforeBeat,
    beatDuration: () => 0.5, // 120 BPM
    timeForBeat: (beat: number) => beat * 0.5,
    effectiveNow: () => nowSec,
    effectiveBeat: () => nowSec / 0.5,
  } as AudioClock;
}

function makeScore(notes: { t: number; piece: PieceId }[]): Score {
  return {
    version: 1,
    title: "Teste Dificuldade",
    bpm: 120,
    timeSignature: [4, 4],
    audio: { drums: null, backing: null },
    sections: [{ id: "a", name: "A", startBar: 0, barCount: 2, kind: "groove" }],
    notes: notes.map((n) => ({ bar: 0, t: n.t, piece: n.piece, vel: 100 })),
  };
}

function setup(difficulty: JudgeDifficultyId, notes: { t: number; piece: PieceId }[], nowSec = 0.01, silentBeforeBeat: number | null = null) {
  const clock = makeClock(nowSec, silentBeforeBeat);
  const loop = new ScoreLoop(clock, {} as Synth);
  loop.load(makeScore(notes), true);
  loop.ensureFuture(0);
  const judge = new HitJudge(clock, {} as Synth, loop);
  judge.difficulty = difficulty;
  return { clock, loop, judge };
}

describe("4-level judging difficulty", () => {
  it("exposes 4 ordered levels with fun PT-BR names including El Estepario Siberiano", () => {
    expect(JUDGE_DIFFICULTY_IDS).toEqual(["mamae", "ninguem", "baqueta", "estepario"]);
    expect(JUDGE_DIFFICULTIES.mamae.level).toBe(1);
    expect(JUDGE_DIFFICULTIES.ninguem.level).toBe(2);
    expect(JUDGE_DIFFICULTIES.baqueta.level).toBe(3);
    expect(JUDGE_DIFFICULTIES.estepario.level).toBe(4);
    expect(JUDGE_DIFFICULTIES.estepario.name).toContain("Estepario");
  });

  it("Level 1 (Orgulho da Mamãe): any pad in time clears all simultaneous notes without punishing extras", () => {
    const { loop, judge } = setup("mamae", [
      { t: 0, piece: "kick" },
      { t: 0, piece: "hihat_closed" },
    ]);
    judge.registerInput("tom_high", 100);
    expect(loop.active.every((n) => n.hit)).toBe(true);
    expect(judge.perfect).toBe(2);
    expect(judge.miss).toBe(0);

    // Extra hit with no notes remaining is not punished
    judge.registerInput("crash", 100);
    expect(judge.miss).toBe(0);
  });

  it("Level 2 (Ninguém Tá Vendo): any pads count, but needs at least as many distinct pads as simultaneous notes", () => {
    const { loop, judge } = setup("ninguem", [
      { t: 0, piece: "kick" },
      { t: 0, piece: "hihat_closed" },
    ]);

    // 1 pad clears only 1 of the 2 simultaneous notes
    judge.registerInput("snare", 100);
    expect(loop.active.filter((n) => n.hit)).toHaveLength(1);
    expect(judge.perfect).toBe(1);

    // Re-hitting the exact same pad on the same chord beat does NOT satisfy the 2nd note
    judge.registerInput("snare", 100);
    expect(loop.active.filter((n) => n.hit)).toHaveLength(1);
    expect(judge.miss).toBe(0);

    // Hitting a 2nd distinct pad clears the 2nd note
    judge.registerInput("tom_floor", 100);
    expect(loop.active.every((n) => n.hit)).toBe(true);
    expect(judge.perfect).toBe(2);

    // A 3rd extra pad is not punished ("pelo menos a mesma quantidade")
    judge.registerInput("crash", 100);
    expect(judge.miss).toBe(0);
  });

  it("Level 3 (Baqueta Quebrada): exact piece required, extra/wrong hits are ignored", () => {
    const { loop, judge } = setup("baqueta", [{ t: 0, piece: "kick" }]);

    judge.registerInput("snare", 100);
    expect(loop.active[0].hit).toBe(false);
    expect(judge.miss).toBe(0);

    judge.registerInput("kick", 100);
    expect(loop.active[0].hit).toBe(true);
    expect(judge.perfect).toBe(1);

    // Extra hit after clearing is ignored
    judge.registerInput("crash", 100);
    expect(judge.miss).toBe(0);
  });

  it("Level 4 (El Estepario Siberiano): exact piece required and extra/wrong hits count as miss & break combo", () => {
    const { loop, judge } = setup("estepario", [{ t: 0, piece: "kick" }]);

    // Exact hit scores and builds combo
    judge.registerInput("kick", 100);
    expect(loop.active[0].hit).toBe(true);
    expect(judge.perfect).toBe(1);
    expect(judge.combo).toBe(1);

    // Extra hit immediately penalizes and resets combo
    judge.registerInput("snare", 100);
    expect(judge.miss).toBe(1);
    expect(judge.combo).toBe(0);
    expect(judge.lastJudgment).toBe("miss");
  });

  it("Level 4 does not penalize warm-up taps during count-in before downbeat", () => {
    const { judge } = setup("estepario", [{ t: 0, piece: "kick" }], -1.5, 0);
    judge.registerInput("snare", 100);
    expect(judge.miss).toBe(0);
  });

  it("Level 4 ignores accidental hihat_pedal chicks on charts without hihat_pedal notes when crosstalk filter is on", () => {
    const { judge } = setup("estepario", [{ t: 0, piece: "kick" }]);
    judge.registerInput("kick", 100);
    expect(judge.combo).toBe(1);

    // Resting/closing foot triggers hihat_pedal on a song that has no hihat_pedal notes
    judge.registerInput("hihat_pedal", 70);
    expect(judge.miss).toBe(0);
    expect(judge.combo).toBe(1);

    // Turning off accidental pedal protection restores strict Level 4 penalty
    judge.ignoreAccidentalPedal = false;
    judge.registerInput("hihat_pedal", 70);
    expect(judge.miss).toBe(1);
    expect(judge.combo).toBe(0);
  });

  it("Level 4 still judges hihat_pedal strictly when the chart actually contains hihat_pedal notes", () => {
    const { loop, judge } = setup("estepario", [{ t: 0, piece: "hihat_pedal" }]);
    judge.registerInput("hihat_pedal", 90);
    expect(loop.active[0].hit).toBe(true);
    expect(judge.perfect).toBe(1);
    expect(judge.miss).toBe(0);

    // Extra off-chart pedal stomp after clearing is penalized on Level 4
    judge.registerInput("hihat_pedal", 90);
    expect(judge.miss).toBe(1);
    expect(judge.combo).toBe(0);
  });

  it("persists judgeDifficulty and crosstalkFilter in ProfilePrefs with safe fallback", () => {
    expect(parsePrefs({ judgeDifficulty: "estepario" }, "adult").judgeDifficulty).toBe("estepario");
    expect(parsePrefs({ judgeDifficulty: "mamae" }, "kid").judgeDifficulty).toBe("mamae");
    expect(parsePrefs({ judgeDifficulty: "invalid" }, "adult").judgeDifficulty).toBe("baqueta");
    expect(parsePrefs({}, "adult").crosstalkFilter).toBe(true);
    expect(parsePrefs({ crosstalkFilter: false }, "adult").crosstalkFilter).toBe(false);
    expect(parsePrefs({ crosstalkFilter: "yes" }, "kid").crosstalkFilter).toBe(true);
  });
});
