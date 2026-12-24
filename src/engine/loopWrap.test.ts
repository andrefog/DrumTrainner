import { describe, expect, it } from "vitest";
import { AudioClock } from "../audio/AudioClock";
import type { Synth } from "../audio/Synth";
import { HitJudge } from "../judge/HitJudge";
import { ScoreLoop } from "../score/ScoreLoop";
import type { PieceId, Score } from "../types/score";
import { WaitModeEngine } from "./waitMode";
import type { WaitPassage } from "./waitPassage";

function makeLoopPassage(
  notes: Array<{ beatInBar: number; piece: PieceId }>,
  bpm = 120,
  beatsPerBar = 4,
): WaitPassage {
  return {
    title: "Loop Wrap Test",
    bpm,
    beatsPerBar,
    beatUnit: 4,
    sourceStartBar: 0,
    sourceEndBar: 0,
    barCount: 1,
    notes: notes
      .map((n) => ({
        bar: 0,
        beatInBar: n.beatInBar,
        absBeat: n.beatInBar,
        piece: n.piece,
        vel: 100,
      }))
      .sort((a, b) => a.absBeat - b.absBeat),
  };
}

function makeFakeSynth(): Synth {
  return {
    hit: () => {},
    padHit: () => {},
    click: () => {},
    getMix: () => ({ masterVolume: 1, metronomeVolume: 1, padVolume: 1, muteInternalPads: false }),
  } as unknown as Synth;
}

describe("Monotonic unrolled loop — WaitModeEngine (Aprender / Treinos)", () => {
  it("matches an early hit (-40ms) right before the loop wrap against cycle 1 downbeat without losing it", () => {
    // 1 bar = 4 beats at 120 BPM = 2.00s. First note at 0.00s (beat 0), last note at 1.75s (beat 3.5).
    const passage = makeLoopPassage([
      { beatInBar: 0, piece: "kick" },
      { beatInBar: 3.5, piece: "snare" },
    ]);

    for (const mode of ["free", "together"] as const) {
      const engine = new WaitModeEngine(passage, {
        barsPerPage: 1,
        chordMode: mode,
        hitWindowPreset: "adult",
      });
      engine.play(0);

      // Cycle 0: hit beat 0 (0.00s) and beat 3.5 (1.75s) cleanly on time
      const c0n0 = engine.registerHit("kick", 100, 0.0);
      expect(c0n0.matchedCycle).toBe(0);
      expect(c0n0.judgment).toBe("perfect");

      engine.advance(1.75);
      const c0n1 = engine.registerHit("snare", 100, 1.75);
      expect(c0n1.matchedCycle).toBe(0);
      expect(c0n1.judgment).toBe("perfect");

      // Early hit at 1.96s (-40ms before cycle 1 downbeat at 2.00s)!
      engine.advance(1.96);
      const earlyWrapHit = engine.registerHit("kick", 100, 1.96);
      expect(earlyWrapHit.completedStep).toBe(true);
      expect(earlyWrapHit.matchedCycle).toBe(1);
      expect(earlyWrapHit.matchedInstanceId).toBe("1_cycle_1");
      expect(earlyWrapHit.judgment).toBe("perfect");
      expect(earlyWrapHit.deltaMs).toBe(-40);

      // Cross the wrap boundary to 2.05s:
      // - Never freezes in Junto (downbeat of cycle 1 was already hit!)
      // - Visual feedback for step 1 (beat 0) is NOT wiped on wrap!
      // - Cycle 0 report emitted with 100% Platinum!
      engine.advance(2.05);
      expect(engine.status).toBe("playing");
      expect(engine.cycleIndex).toBe(1);
      const snap = engine.snapshot();
      expect(snap.completedStepIds.has(1)).toBe(true);
      expect(snap.missedStepIds.size).toBe(0);
      expect(snap.lastPassReport?.cycle).toBe(0);
      expect(snap.lastPassReport?.accuracy).toBe(100);
      expect(snap.lastPassReport?.platinum).toBe(true);
    }
  });

  it("matches an exact hit right on the wrap boundary (2.00s) as Perfeito on cycle 1", () => {
    const passage = makeLoopPassage([
      { beatInBar: 0, piece: "kick" },
      { beatInBar: 3.5, piece: "snare" },
    ]);
    const engine = new WaitModeEngine(passage, {
      barsPerPage: 1,
      chordMode: "free",
      hitWindowPreset: "adult",
    });
    engine.play(0);

    engine.advance(0.0);
    expect(engine.registerHit("kick", 100, 0.0).matchedCycle).toBe(0);
    engine.advance(1.75);
    expect(engine.registerHit("snare", 100, 1.75).matchedCycle).toBe(0);

    // Exact hit at t = 2.00s (beat 4.0 = downbeat of cycle 1)
    engine.advance(2.0);
    const exactHit = engine.registerHit("kick", 100, 2.0);
    expect(exactHit.completedStep).toBe(true);
    expect(exactHit.matchedCycle).toBe(1);
    expect(exactHit.judgment).toBe("perfect");
    expect(exactHit.deltaMs).toBe(0);
  });

  it("matches a late hit (+50ms) AFTER the wrap against the last note of cycle 0 without stealing cycle 1 downbeat", () => {
    // 1 bar = 2.00s: kick at 0.00s (beat 0), snare at 1.98s (beat 3.96)
    const passage = makeLoopPassage([
      { beatInBar: 0, piece: "kick" },
      { beatInBar: 3.96, piece: "snare" },
    ]);
    const engine = new WaitModeEngine(passage, {
      barsPerPage: 1,
      chordMode: "free",
      hitWindowPreset: "adult",
    });
    engine.play(0);

    // Hit cycle 0 kick at 0.00s
    expect(engine.registerHit("kick", 100, 0.0).matchedCycle).toBe(0);

    // Cross the loop wrap to t = 2.03s (already in cycle 1, +50ms after cycle 0's snare at 1.98s!)
    engine.advance(2.03);
    expect(engine.cycleIndex).toBe(1);

    // Hit snare at 2.03s -> MUST match cycle 0's snare (+50ms -> good) and complete cycle 0 cleanly!
    const lateSnare = engine.registerHit("snare", 100, 2.03);
    expect(lateSnare.completedStep).toBe(true);
    expect(lateSnare.matchedCycle).toBe(0);
    expect(lateSnare.judgment).toBe("good");
    expect(lateSnare.deltaMs).toBe(50);

    // Cycle 0 report now emits with 100% accuracy (0 misses)!
    const report0 = engine.snapshot().lastPassReport!;
    expect(report0.cycle).toBe(0);
    expect(report0.perfect).toBe(1);
    expect(report0.good).toBe(1);
    expect(report0.miss).toBe(0);
    expect(report0.accuracy).toBe(100);
    expect(report0.platinum).toBe(true);

    // And cycle 1's kick at 2.00s (+35ms late at 2.035s) is still intact and hittable as Perfeito!
    const cycle1Kick = engine.registerHit("kick", 100, 2.035);
    expect(cycle1Kick.completedStep).toBe(true);
    expect(cycle1Kick.matchedCycle).toBe(1);
    expect(cycle1Kick.judgment).toBe("perfect");
  });

  it("handles multiple consecutive cycles (0 -> 1 -> 2 -> 5) with monotonic metronome and bounded sliding window", () => {
    const passage = makeLoopPassage([
      { beatInBar: 0, piece: "kick" },
      { beatInBar: 2, piece: "snare" },
    ]);
    const engine = new WaitModeEngine(passage, {
      barsPerPage: 1,
      chordMode: "free",
      hitWindowPreset: "adult",
      metronome: true,
    });
    engine.play(0);

    const metroBeats: number[] = [];
    for (let cycle = 0; cycle < 6; cycle++) {
      const baseSec = cycle * 2.0;

      // Hit downbeat slightly early (-20ms) on cycles >= 1, exact on cycle 0
      const kickSec = cycle === 0 ? 0.0 : baseSec - 0.02;
      if (kickSec > 0) engine.advance(kickSec);
      const kickHit = engine.registerHit("kick", 100, kickSec);
      expect(kickHit.matchedCycle).toBe(cycle);
      expect(kickHit.judgment).toBe("perfect");

      // Collect metronome clicks through the bar
      for (const offset of [0.05, 0.55, 1.05, 1.55]) {
        const t = baseSec + offset;
        engine.advance(t);
        for (const click of engine.collectMetronomeClicks(t, 0.1)) {
          metroBeats.push(click.beat);
        }
      }

      // Hit snare on beat 2 (baseSec + 1.0s) already passed above -> let's hit at baseSec + 1.0s directly
      // (Re-run cleanly below: hit snare at baseSec + 1.00s before advancing past 1.55s)
    }

    // Verify bounded sliding window memory: at most 3 cycles ([cycle-1, cycle, cycle+1]) in memory!
    expect(engine.activeWindowCycles().length).toBeLessThanOrEqual(3);
    expect(engine.activeWindowCycles()).toEqual([4, 5, 6]);

    // Verify metronome beats were strictly increasing with zero duplicate beats across wraps
    for (let i = 1; i < metroBeats.length; i++) {
      expect(metroBeats[i]).toBeGreaterThan(metroBeats[i - 1]);
    }
  });

  it("scores every first note across cycles 0 -> 1 -> 2 -> 3 with 100% Platinum in both Junto and Livre", () => {
    const passage = makeLoopPassage([
      { beatInBar: 0, piece: "kick" },
      { beatInBar: 3.5, piece: "snare" },
    ]);

    for (const mode of ["together", "free"] as const) {
      const engine = new WaitModeEngine(passage, {
        barsPerPage: 1,
        chordMode: mode,
        hitWindowPreset: "adult",
      });
      engine.play(0);

      for (let cycle = 0; cycle < 4; cycle++) {
        const baseSec = cycle * 2.0;
        const kickT = cycle === 0 ? 0.01 : baseSec - 0.03; // -30ms early across every wrap!
        engine.advance(kickT);
        const k = engine.registerHit("kick", 100, kickT);
        expect(k.matchedCycle).toBe(cycle);
        expect(k.judgment).toBe("perfect");

        const snareT = baseSec + 1.75;
        engine.advance(snareT);
        const s = engine.registerHit("snare", 100, snareT);
        expect(s.matchedCycle).toBe(cycle);
        expect(s.judgment).toBe("perfect");
      }

      // Advance past cycle 3 end (8.00s)
      engine.advance(8.05);
      const snap = engine.snapshot();
      expect(snap.completedPasses).toBe(4);
      expect(snap.lastPassReport?.cycle).toBe(3);
      expect(snap.lastPassReport?.accuracy).toBe(100);
      expect(snap.lastPassReport?.platinum).toBe(true);
      expect(engine.activeWindowCycles().length).toBeLessThanOrEqual(3);
    }
  });
});

describe("Monotonic unrolled section loop — AudioClock + ScoreLoop + HitJudge (Songs)", () => {
  function setupSongLoop() {
    let fakeNow = 0;
    const clock = new AudioClock();
    clock.bpm = 120; // 2 beats/sec -> 1 bar (4 beats) = 2.00s
    clock.beatsPerBar = 4;
    clock.ctx = {
      get currentTime() {
        return fakeNow;
      },
      state: "running",
    } as unknown as AudioContext;
    clock.now = () => fakeNow;

    const synth = makeFakeSynth();
    const loop = new ScoreLoop(clock, synth);
    const judge = new HitJudge(clock, synth, loop);
    judge.difficulty = "baqueta";
    judge.windowPreset = "adult";

    // 4-bar song; section loop covers bar 1 only (beats 4..8 -> 2.00s..4.00s, loopDuration = 2.00s)
    const score: Score = {
      version: 1,
      title: "Song Loop Wrap Test",
      bpm: 120,
      timeSignature: [4, 4],
      audio: { drums: null, backing: null },
      sections: [{ id: "s1", name: "Groove", startBar: 0, barCount: 4, kind: "groove" }],
      notes: [
        { bar: 1, t: 0, piece: "kick", vel: 100 },     // 0.00s into loop (beat 4)
        { bar: 1, t: 3.96, piece: "snare", vel: 100 }, // 1.98s into loop (beat 7.96)
      ],
    };
    loop.load(score, true);

    // Activate monotonic section loop on bar 1 (beats [4, 8))
    const span = { startBeat: 4, endBeat: 8 };
    clock.setLoopBeatSpan(span);
    clock.pausedBeats = 4;
    clock.origin = 0;
    clock.playing = true;
    clock.paused = false;
    loop.setSectionLoop(span, 4);

    return {
      clock,
      loop,
      judge,
      setTime(t: number) {
        fakeNow = t;
        loop.ensureFuture(clock.currentBeat());
      },
    };
  }

  it("matches early (-40ms), exact (0ms), and late (+50ms after wrap) hits across song section loop boundaries", () => {
    const { clock, loop, judge, setTime } = setupSongLoop();

    // Cycle 0 downbeat at t = 0.00s (continuous beat 4)
    setTime(0.0);
    judge.registerInput("kick", 100, "midi");
    expect(judge.perfect).toBe(1);
    expect(judge.lastJudgment).toBe("perfect");

    // Early hit at t = 1.96s (-40ms before cycle 1 downbeat at t = 2.00s / beat 8)!
    setTime(1.96);
    judge.registerInput("kick", 100, "midi");
    expect(judge.perfect).toBe(2);
    expect(judge.lastJudgment).toBe("perfect");
    expect(judge.lastMs).toBe(-40);
    const cycle1Kick = loop.active.find((n) => n.instanceId === "0_cycle_1");
    expect(cycle1Kick?.hit).toBe(true);

    // Cross wrap to t = 2.03s (+50ms after cycle 0's snare at 1.98s / beat 7.96)!
    setTime(2.03);
    expect(clock.currentBeat()).toBeCloseTo(8.06, 3); // strictly monotonic!
    expect(clock.projectedBeat()).toBeCloseTo(4.06, 3); // visual projection wraps cleanly into [4, 8)!

    judge.registerInput("snare", 100, "midi");
    expect(judge.good).toBe(1);
    expect(judge.lastJudgment).toBe("good");
    expect(judge.lastMs).toBe(50);
    const cycle0Snare = loop.active.find((n) => n.instanceId === "1_cycle_0");
    expect(cycle0Snare?.hit).toBe(true);

    // Advance across cycle 1 -> cycle 2 exact wrap at t = 4.00s (beat 12)!
    setTime(4.0);
    judge.registerInput("kick", 100, "midi");
    expect(judge.perfect).toBe(3);
    expect(judge.lastMs).toBe(0);
    const cycle2Kick = loop.active.find((n) => n.instanceId === "0_cycle_2");
    expect(cycle2Kick?.hit).toBe(true);
  });

  it("prunes old cycles as continuousTime advances across 10+ loop cycles so memory stays bounded", () => {
    const { clock, loop, judge, setTime } = setupSongLoop();

    for (let cycle = 0; cycle < 10; cycle++) {
      const baseSec = cycle * 2.0;
      setTime(baseSec);
      judge.registerInput("kick", 100, "midi");
      setTime(baseSec + 1.98);
      judge.registerInput("snare", 100, "midi");
    }

    expect(judge.perfect).toBe(20);
    expect(judge.miss).toBe(0);
    expect(clock.currentBeat()).toBeCloseTo(43.96, 2);
    expect(clock.projectedBeat()).toBeCloseTo(7.96, 2);

    // Old cycles (0..7) must have been pruned from active memory
    const cycles = loop.activeLoopCycles();
    expect(cycles[0]).toBeGreaterThanOrEqual(8);
    expect(loop.active.every((n) => (n.cycle ?? 0) >= 8)).toBe(true);
  });
});
