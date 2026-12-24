import { describe, expect, it } from "vitest";
import {
  PRACTICE_START_MODE_KEY,
  parsePracticeStartMode,
  readPracticeStartMode,
  writePracticeStartMode,
} from "../prefs/uiPrefs";
import { computeRollingTimelineMetrics, rollingTimeToX } from "../render/rollingTimeline";
import { computeRollingStaffMetrics } from "../render/staffDraw";
import type { PieceId } from "../types/score";
import { WaitModeEngine } from "./waitMode";
import type { WaitPassage } from "./waitPassage";

function makePassage(
  notes: Array<{ bar: number; beatInBar: number; piece: PieceId; vel?: number }>,
  barCount = 1,
  bpm = 120,
  beatsPerBar = 4,
  sourceStartBar = 0,
): WaitPassage {
  return {
    title: "Rolling Practice Test",
    bpm,
    beatsPerBar,
    beatUnit: 4,
    sourceStartBar,
    sourceEndBar: sourceStartBar + barCount - 1,
    barCount,
    notes: notes
      .map((n) => ({
        bar: n.bar,
        beatInBar: n.beatInBar,
        absBeat: n.bar * beatsPerBar + n.beatInBar,
        piece: n.piece,
        vel: n.vel ?? 100,
      }))
      .sort((a, b) => a.absBeat - b.absBeat),
  };
}

describe("Rolling loop window — continuous multi-cycle splicing", () => {
  it("generates continuously ordered notes across cycles 0, 1, and 2 for a 1-bar (2.0s) loop with a 4.0s lookahead window", () => {
    // 1 bar = 4 beats at 120 BPM = 2.0s per loop cycle
    const passage = makePassage(
      [
        { bar: 0, beatInBar: 0, piece: "kick" },  // 0.0s
        { bar: 0, beatInBar: 1, piece: "snare" }, // 0.5s
        { bar: 0, beatInBar: 2, piece: "kick" },  // 1.0s
        { bar: 0, beatInBar: 3, piece: "snare" }, // 1.5s
      ],
      1,
      120,
      4,
      4, // Comp. 5 in original score
    );

    const engine = new WaitModeEngine(passage, {
      startMode: "first-hit",
      chordMode: "free",
    });

    const win = engine.getRollingWindow(4.0, 0.5);
    expect(win.continuousTimeSec).toBeCloseTo(0, 6);
    expect(win.minCycle).toBe(0);
    expect(win.maxCycle).toBe(2);

    // Must return notes from cycles 0, 1, and 2 continuously sorted with zero gaps!
    const cyclesSeen = new Set(win.steps.map((s) => s.cycle));
    expect(cyclesSeen).toEqual(new Set([0, 1, 2]));

    // 4 notes in cycle 0 (0.0..1.5s) + 4 notes in cycle 1 (2.0..3.5s) + beat 0 of cycle 2 (4.0s) = 9 steps
    expect(win.steps.map((s) => s.absTimeSec)).toEqual([0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0]);
    for (let i = 1; i < win.steps.length; i++) {
      expect(win.steps[i].absTimeSec - win.steps[i - 1].absTimeSec).toBeCloseTo(0.5, 5);
    }

    // Cycle boundary markers sit cleanly at 2.0s (cycle 1) and 4.0s (cycle 2) restarting at Comp. 5
    const seams = win.markers.filter((m) => m.kind === "cycle-boundary");
    expect(seams.map((m) => ({ cycle: m.cycle, t: m.absTimeSec, bar: m.barNumber }))).toEqual([
      { cycle: 1, t: 2.0, bar: 5 },
      { cycle: 2, t: 4.0, bar: 5 },
    ]);
  });

  it("fills visible lookahead continuously across consecutive cycles for multi-bar (N-bar) loops without gaps", () => {
    // 2-bar passage (8 beats at 120 BPM = 4.0s per cycle), Comp. 3–4
    const passage = makePassage(
      [
        { bar: 0, beatInBar: 0, piece: "kick" },  // 0.0s
        { bar: 0, beatInBar: 2, piece: "snare" }, // 1.0s
        { bar: 1, beatInBar: 0, piece: "kick" },  // 2.0s
        { bar: 1, beatInBar: 2, piece: "snare" }, // 3.0s
      ],
      2,
      120,
      4,
      2,
    );

    const engine = new WaitModeEngine(passage, {
      startMode: "immediate",
      chordMode: "free",
    });
    engine.play(0);
    // Advance to t = 2.5s (inside bar 2 of cycle 0) -> with 5.5s lookahead reaches 8.0s (cycles 0, 1, and 2)!
    engine.advance(2.5);
    const win = engine.getRollingWindow(5.5, 0.5);
    expect(win.steps.map((s) => s.absTimeSec)).toEqual([2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0]);
    expect(new Set(win.steps.map((s) => s.cycle))).toEqual(new Set([0, 1, 2]));
    const seams = win.markers.filter((m) => m.kind === "cycle-boundary");
    expect(seams.map((m) => ({ cycle: m.cycle, t: m.absTimeSec, bar: m.barNumber }))).toEqual([
      { cycle: 1, t: 4.0, bar: 3 },
      { cycle: 2, t: 8.0, bar: 3 },
    ]);
  });

  it("produces identical horizontal X coordinates for 2D rolling lanes and 5-line rolling staff at any continuousTimeSec", () => {
    const widths = [320, 640, 1024, 1600];
    const bpms = [72, 100, 120, 165];
    const sampleTimes = [-1.5, 0, 0.37, 1.98, 4.25];
    const noteTimes = [0, 0.5, 1.25, 2.0, 3.75, 5.5];

    for (const width of widths) {
      for (const bpm of bpms) {
        const lanesMetrics = computeRollingTimelineMetrics(width, bpm);
        const staffMetrics = computeRollingStaffMetrics(width, 160, bpm);

        expect(staffMetrics.hitX).toBe(lanesMetrics.hitX);
        expect(staffMetrics.pxPerSecond).toBeCloseTo(lanesMetrics.pxPerSecond, 8);
        expect(staffMetrics.lookaheadSec).toBeCloseTo(lanesMetrics.lookaheadSec, 8);

        for (const continuousTimeSec of sampleTimes) {
          for (const absTimeSec of noteTimes) {
            const x2D = rollingTimeToX(absTimeSec, continuousTimeSec, lanesMetrics);
            const xStaff = rollingTimeToX(absTimeSec, continuousTimeSec, staffMetrics);
            expect(xStaff).toBeCloseTo(x2D, 8);
          }
        }
      }
    }
  });

  it("keeps per-cycle judgment feedback attached to cycle 0 notes gliding left while cycle 1 arrives clean on the right", () => {
    const passage = makePassage(
      [
        { bar: 0, beatInBar: 0, piece: "kick" },
        { bar: 0, beatInBar: 2, piece: "snare" },
      ],
      1,
      120,
    );
    const engine = new WaitModeEngine(passage, {
      startMode: "first-hit",
      chordMode: "free",
      hitWindowPreset: "adult",
    });

    engine.play(10.0);
    // Hit first note -> perfect on 1_cycle_0
    const hit = engine.registerHit("kick", 100, 10.0);
    expect(hit.matchedInstanceId).toBe("1_cycle_0");
    expect(hit.judgment).toBe("perfect");

    // Advance 0.30s -> 1_cycle_0 is now to the left of Hit Line, while 1_cycle_1 approaches from the right!
    engine.advance(10.3);
    const win = engine.getRollingWindow(4.0, 0.8);
    const c0Kick = win.steps.find((s) => s.instanceId === "1_cycle_0");
    const c1Kick = win.steps.find((s) => s.instanceId === "1_cycle_1");
    expect(c0Kick?.judged).toBe(true);
    expect(c0Kick?.judgment).toBe("perfect");
    expect(c1Kick?.judged).toBe(false);
    expect(c1Kick?.judgment).toBeNull();
  });
});

describe("Practice start mode — first-hit (armed / waiting_first_hit)", () => {
  it("freezes continuousTimeSec indefinitely while armed without generating misses or metronome clicks", () => {
    const passage = makePassage(
      [
        { bar: 0, beatInBar: 0, piece: "kick" },
        { bar: 0, beatInBar: 1, piece: "snare" },
      ],
      1,
      120,
    );

    for (const chordMode of ["together", "free"] as const) {
      const engine = new WaitModeEngine(passage, {
        startMode: "first-hit",
        chordMode,
        metronome: true,
        hitWindowPreset: "adult",
      });

      engine.play(5.0);
      expect(engine.status).toBe("armed");
      expect(engine.continuousTimeSec).toBe(0);
      expect(engine.armedPieces).toEqual(["kick"]);

      // Wait 12 full seconds before hitting: clock stays frozen, zero misses, zero clicks!
      expect(engine.advance(8.0)).toBe(false);
      expect(engine.advance(17.0)).toBe(false);
      expect(engine.status).toBe("armed");
      expect(engine.continuousTimeSec).toBe(0);
      expect(engine.snapshot().missedStepIds.size).toBe(0);
      expect(engine.snapshot().lastJudgment).toBeNull();
      expect(engine.collectMetronomeClicks(17.0, 0.2)).toEqual([]);
    }
  });

  it("ignores wrong pieces while armed without starting or scoring an error", () => {
    const passage = makePassage(
      [
        { bar: 0, beatInBar: 0, piece: "kick" },
        { bar: 0, beatInBar: 2, piece: "snare" },
      ],
      1,
      120,
    );

    const engine = new WaitModeEngine(passage, {
      startMode: "first-hit",
      chordMode: "free",
    });
    engine.play(1.0);
    expect(engine.status).toBe("armed");

    const wrong = engine.registerHit("snare", 100, 3.5);
    expect(wrong.completedStep).toBe(false);
    expect(wrong.judgment).toBeNull();
    expect(engine.status).toBe("armed");
    expect(engine.continuousTimeSec).toBe(0);
    expect(engine.snapshot().armedWrongPiece).toBe("snare");
    expect(engine.snapshot().lastJudgment).toBeNull();

    // Still zero errors once the correct piece starts and completes the cycle!
    const startHit = engine.registerHit("kick", 100, 4.0);
    expect(startHit.judgment).toBe("perfect");
    expect(startHit.deltaMs).toBe(0);
    expect(engine.status).toBe("playing");

    engine.advance(5.0);
    expect(engine.registerHit("snare", 100, 5.0).judgment).toBe("perfect");
    engine.advance(6.1);
    const report = engine.snapshot().lastPassReport!;
    expect(report.wrongHits).toBe(0);
    expect(report.miss).toBe(0);
    expect(report.accuracy).toBe(100);
  });

  it("judges single first note as perfect (deltaMs === 0), anchors clock, and schedules metronome from next beat only", () => {
    // First note starts at beat 1 (0.50s into bar) to verify `anchorAudioTime = nowSec - firstNoteTimeSec`!
    const passage = makePassage(
      [
        { bar: 0, beatInBar: 1, piece: "snare" }, // 0.50s
        { bar: 0, beatInBar: 2, piece: "kick" },  // 1.00s
      ],
      1,
      120,
    );

    for (const chordMode of ["together", "free"] as const) {
      const engine = new WaitModeEngine(passage, {
        startMode: "first-hit",
        chordMode,
        metronome: true,
        hitWindowPreset: "adult",
      });
      engine.play(2.0);
      expect(engine.status).toBe("armed");
      expect(engine.continuousBeat).toBe(1);
      expect(engine.continuousTimeSec).toBeCloseTo(0.5, 6);

      // Drummer hits snare at t = 10.000s!
      const hit = engine.registerHit("snare", 110, 10.0);
      expect(hit.completedStep).toBe(true);
      expect(hit.judgment).toBe("perfect");
      expect(hit.deltaMs).toBe(0);
      expect(engine.status).toBe("playing");
      // anchorAudioTime = audioCtx.currentTime (10.0) - firstNoteTimeSec (0.5) = 9.5s!
      expect(engine.anchorAudioTimeSec).toBeCloseTo(9.5, 6);

      // No duplicate/late metronome click on beat 1 (the beat that just triggered start)!
      expect(engine.collectMetronomeClicks(10.0, 0.1)).toEqual([]);

      // Next beat (beat 2) click schedules cleanly at t = 10.500s!
      engine.advance(10.45);
      const clicks = engine.collectMetronomeClicks(10.45, 0.1);
      expect(clicks.length).toBe(1);
      expect(clicks[0].beat).toBe(2);
      expect(clicks[0].whenSec).toBeCloseTo(10.5, 4);

      // Next note (kick on beat 2) lands cleanly at t = 10.500s -> Perfeito!
      engine.advance(10.5);
      const nextHit = engine.registerHit("kick", 105, 10.5);
      expect(nextHit.completedStep).toBe(true);
      expect(nextHit.judgment).toBe("perfect");
      expect(nextHit.deltaMs).toBe(0);
    }
  });

  it("handles simultaneous opening chord (kick + hihat_closed): hitting hihat at 10.000s and kick at 10.015s judges both perfect in Livre and Junto", () => {
    const passage = makePassage(
      [
        { bar: 0, beatInBar: 0, piece: "kick" },
        { bar: 0, beatInBar: 0, piece: "hihat_closed" },
        { bar: 0, beatInBar: 1, piece: "snare" }, // 0.50s after anchor -> arrives at 10.500s!
      ],
      1,
      120,
    );

    for (const chordMode of ["free", "together"] as const) {
      const engine = new WaitModeEngine(passage, {
        startMode: "first-hit",
        chordMode,
        metronome: true,
        hitWindowPreset: "adult",
      });

      engine.play(2.0);
      expect(engine.status).toBe("armed");
      expect(engine.armedPieces).toEqual(["kick", "hihat_closed"]);

      // 1st limb: hihat_closed at t = 10.000s -> anchors clock immediately, perfect (deltaMs = 0)
      const h1 = engine.registerHit("hihat_closed", 100, 10.0);
      expect(h1.judgment).toBe("perfect");
      expect(h1.deltaMs).toBe(0);
      expect(h1.completedStep).toBe(false);
      expect(engine.status).toBe("playing");
      expect(engine.anchorAudioTimeSec).toBeCloseTo(10.0, 6);

      // Frame passes at 10.008s: must NOT freeze in Junto before the foot arrives!
      engine.advance(10.008);
      expect(engine.status).toBe("playing");

      // 2nd limb: kick arrives 15ms later at t = 10.015s -> perfect (+15ms), completes opening chord!
      engine.advance(10.015);
      const h2 = engine.registerHit("kick", 105, 10.015);
      expect(h2.completedStep).toBe(true);
      expect(h2.judgment).toBe("perfect");
      expect(h2.deltaMs).toBe(15);
      expect(engine.status).toBe("playing");

      // Verify per-voice judgments in rolling window both show perfect!
      const win = engine.getRollingWindow(4.0, 0.5);
      const firstStep = win.steps.find((s) => s.instanceId === "1_cycle_0");
      expect(firstStep?.pieceJudgments.get("hihat_closed")?.judgment).toBe("perfect");
      expect(firstStep?.pieceJudgments.get("kick")?.judgment).toBe("perfect");

      // Next note (snare at beat 1) arrives perfectly synchronized at t = 10.500s!
      engine.advance(10.5);
      const h3 = engine.registerHit("snare", 100, 10.5);
      expect(h3.completedStep).toBe(true);
      expect(h3.judgment).toBe("perfect");
      expect(h3.deltaMs).toBe(0);
    }
  });
});

describe("Practice start mode — count-in (negative pre-roll)", () => {
  it("starts in negative time, emits synchronized count-in clicks, never misses during count-in, and transitions smoothly to cycle 0 beat 1", () => {
    // 4/4 at 120 BPM: 2-bar classic count-in = 8 beats = 4.0s pre-roll (`1.. 2.. 1 2 3 4!`)
    const passage = makePassage(
      [
        { bar: 0, beatInBar: 0, piece: "kick" },
        { bar: 0, beatInBar: 2, piece: "snare" },
      ],
      1,
      120,
    );

    const engine = new WaitModeEngine(passage, {
      startMode: "count-in",
      countInStyle: "classic",
      chordMode: "free",
      metronome: false, // Count-in clicks must STILL sound even if regular metronome is off!
      hitWindowPreset: "adult",
    });

    engine.play(10.0);
    expect(engine.status).toBe("counting_in");
    expect(engine.continuousBeat).toBe(-8);
    expect(engine.continuousTimeSec).toBeCloseTo(-4.0, 6);
    expect(engine.countInLabel).toBe("1 ...");

    // Collect count-in clicks throughout the 4.0s pre-roll (6 clicks: beats -8, -6, -4, -3, -2, -1)
    const collectedBeats: number[] = [];
    const seenLabels = new Set<string>();
    for (let step = 0; step < 80; step++) {
      const t = 10.0 + step * 0.05; // 50ms steps from 10.00s to 13.95s
      engine.advance(t);
      if (engine.countInLabel) seenLabels.add(engine.countInLabel);
      for (const c of engine.collectMetronomeClicks(t, 0.08)) {
        collectedBeats.push(c.beat);
      }
      // Zero misses during count-in!
      expect(engine.snapshot().missedStepIds.size).toBe(0);
    }

    expect(collectedBeats).toEqual([-8, -6, -4, -3, -2, -1]);
    expect([...seenLabels]).toEqual(["1 ...", "2 ...", "1", "2", "3", "4!"]);
    expect(engine.status).toBe("counting_in");

    // Cross t = 14.000s (beat 0): smooth transition to playing cycle 0!
    engine.advance(14.0);
    expect(engine.status).toBe("playing");
    expect(engine.countInLabel).toBeNull();
    expect(engine.continuousBeat).toBeCloseTo(0, 5);
    expect(engine.cycleIndex).toBe(0);

    // Hitting beat 1 right on t = 14.000s scores Perfeito!
    const beat1 = engine.registerHit("kick", 100, 14.0);
    expect(beat1.completedStep).toBe(true);
    expect(beat1.judgment).toBe("perfect");
    expect(beat1.deltaMs).toBe(0);
  });
});

describe("Practice start mode persistence (uiPrefs)", () => {
  it("persists and parses practiceStartMode safely", () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    };

    expect(parsePracticeStartMode(null)).toBe("first-hit");
    expect(parsePracticeStartMode("invalid")).toBe("first-hit");
    expect(parsePracticeStartMode("count-in")).toBe("count-in");
    expect(readPracticeStartMode(storage)).toBe("first-hit");

    writePracticeStartMode(storage, "count-in");
    expect(store.get(PRACTICE_START_MODE_KEY)).toBe("count-in");
    expect(readPracticeStartMode(storage)).toBe("count-in");

    writePracticeStartMode(storage, "first-hit");
    expect(readPracticeStartMode(storage)).toBe("first-hit");
  });
});

describe("Mini-game rules — Briefing, Learn lap goals, Stars (0–3★), and Platinum (100%)", () => {
  it("keeps clock frozen with zero misses during pre-start briefing until beginFromBriefing is called", () => {
    const passage = makePassage(
      [
        { bar: 0, beatInBar: 0, piece: "kick" },
        { bar: 0, beatInBar: 2, piece: "snare" },
      ],
      1,
      120,
    );

    const engine = new WaitModeEngine(passage, {
      initialBriefing: true,
      targetCycles: 4,
      startMode: "first-hit",
      chordMode: "free",
    });

    expect(engine.status).toBe("briefing");
    expect(engine.continuousTimeSec).toBe(0);

    // Waiting 20 seconds or hitting pads in briefing never moves clock or scores misses/errors
    expect(engine.advance(20.0)).toBe(false);
    expect(engine.registerHit("snare", 100, 20.5).completedStep).toBe(false);
    expect(engine.collectMetronomeClicks(20.5, 0.2)).toEqual([]);
    expect(engine.status).toBe("briefing");
    expect(engine.snapshot().challenge.judgedSteps).toBe(0);
    expect(engine.snapshot().challenge.miss).toBe(0);
    expect(engine.snapshot().challenge.wrongHits).toBe(0);

    // Confirm briefing -> enters armed cleanly
    engine.beginFromBriefing(21.0);
    expect(engine.status).toBe("armed");
    expect(engine.continuousTimeSec).toBe(0);
  });

  it("completes a 4-lap Learn mini-game with 100% Platinum in both Junto and Livre", () => {
    const passage = makePassage(
      [
        { bar: 0, beatInBar: 0, piece: "kick" },
        { bar: 0, beatInBar: 2, piece: "snare" },
      ],
      1,
      120, // 2.0s per bar
    );

    for (const chordMode of ["together", "free"] as const) {
      const engine = new WaitModeEngine(passage, {
        initialBriefing: true,
        targetCycles: 4,
        startMode: "first-hit",
        chordMode,
        hitWindowPreset: "adult",
      });

      engine.beginFromBriefing(10.0);
      expect(engine.status).toBe("armed");

      // Play 4 complete laps (8 notes total) cleanly on time
      for (let lap = 0; lap < 4; lap++) {
        const base = 10.0 + lap * 2.0;
        if (lap > 0) engine.advance(base);
        const h1 = engine.registerHit("kick", 100, base);
        expect(h1.judgment).toBe("perfect");

        engine.advance(base + 1.0);
        const h2 = engine.registerHit("snare", 100, base + 1.0);
        expect(h2.judgment).toBe("perfect");
      }

      // Cross end of lap 4 (18.0s) -> mini-game finishes cleanly with Platinum!
      engine.advance(18.05);
      expect(engine.status).toBe("finished");
      const result = engine.snapshot().challengeResult!;
      expect(result).not.toBeNull();
      expect(result.completedCycles).toBe(4);
      expect(result.targetCycles).toBe(4);
      expect(result.perfect).toBe(8);
      expect(result.miss).toBe(0);
      expect(result.accuracy).toBe(100);
      expect(result.stars).toBe(3);
      expect(result.platinum).toBe(true);
      expect(result.maxCombo).toBe(8);
    }
  });

  it("calculates 0–3 stars accurately across Learn laps when some notes are missed in Livre and Junto", () => {
    // 1 bar with 2 notes * 2 laps = 4 notes total -> 3 hits + 1 miss = 75% -> 2 stars (no Platinum)
    const passage = makePassage(
      [
        { bar: 0, beatInBar: 0, piece: "kick" },
        { bar: 0, beatInBar: 2, piece: "snare" },
      ],
      1,
      120,
    );

    // Livre mode: skip 1 snare (miss), hit the other 3 -> 75% = 2 stars
    const free = new WaitModeEngine(passage, {
      initialBriefing: true,
      targetCycles: 2,
      startMode: "first-hit",
      chordMode: "free",
      hitWindowPreset: "adult",
    });
    free.beginFromBriefing(0);
    free.registerHit("kick", 100, 0);
    // Skip lap 0 snare at 1.0s (exceeds poorMs at 1.2s)
    free.advance(2.0);
    free.registerHit("kick", 100, 2.0);
    free.advance(3.0);
    free.registerHit("snare", 100, 3.0);
    free.advance(4.05);

    expect(free.status).toBe("finished");
    const freeRes = free.snapshot().challengeResult!;
    expect(freeRes.accuracy).toBe(75);
    expect(freeRes.stars).toBe(2);
    expect(freeRes.platinum).toBe(false);
    expect(freeRes.miss).toBe(1);

    // Junto mode: wait 500ms late on lap 0 snare (miss due to real delay clock), hit remaining 3 on time -> 75% = 2 stars
    const together = new WaitModeEngine(passage, {
      initialBriefing: true,
      targetCycles: 2,
      startMode: "first-hit",
      chordMode: "together",
      hitWindowPreset: "adult",
    });
    together.beginFromBriefing(0);
    together.registerHit("kick", 100, 0);
    together.advance(1.1); // freezes on snare expected at 1.0s
    expect(together.status).toBe("waiting");
    together.registerHit("snare", 100, 1.5); // +500ms late -> miss, anchors snare at 1.5s!
    // Next beat 4 (lap 1 kick) arrives 1.0s later at 2.5s; beat 6 (lap 1 snare) at 3.5s; end at 4.5s
    together.advance(2.5);
    together.registerHit("kick", 100, 2.5);
    together.advance(3.5);
    together.registerHit("snare", 100, 3.5);
    together.advance(4.55);

    expect(together.status).toBe("finished");
    const togRes = together.snapshot().challengeResult!;
    expect(togRes.accuracy).toBe(75);
    expect(togRes.stars).toBe(2);
    expect(togRes.platinum).toBe(false);
    expect(togRes.miss).toBe(1);
  });
});
