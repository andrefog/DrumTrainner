import { describe, expect, it } from "vitest";
import { lessonToWaitPassage } from "../learn/chart";
import { STARTER_CURRICULUM } from "../learn/content";
import { barsFromScore, layoutSheet, measureEndBars } from "../notation/compact";
import { beatToTrackRatio, buildPageGridLines } from "../notation/waitLayout";
import type { PieceId, Score } from "../types/score";
import { computeWaitPassAccuracy, WaitModeEngine, waitPassToSessionSummary } from "./waitMode";
import { extractWaitPassage, formatBarRangeLabel, type WaitPassage } from "./waitPassage";

function makePassage(
  notes: Array<{ bar: number; beatInBar: number; piece: PieceId; vel?: number }>,
  barCount = 2,
  bpm = 120,
  beatsPerBar = 4,
): WaitPassage {
  return {
    title: "Teste Wait",
    bpm,
    beatsPerBar,
    beatUnit: 4,
    sourceStartBar: 0,
    sourceEndBar: barCount - 1,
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

describe("WaitModeEngine — Junto (wait with real delay clock) & Livre (continuous)", () => {
  it("Junto: judges Perfeito, Bom, and Ruim smoothly without freezing when hit on time", () => {
    const passage = makePassage(
      [
        { bar: 0, beatInBar: 1, piece: "kick" },   // expected at 0.50s
        { bar: 0, beatInBar: 2, piece: "snare" },  // expected at 1.00s
        { bar: 0, beatInBar: 3, piece: "kick" },   // expected at 1.50s
      ],
      1,
      120, // 2 beats/sec -> 0.5s per beat
    );
    const engine = new WaitModeEngine(passage, { chordMode: "together", hitWindowPreset: "adult" });
    engine.play(10.0);

    // Beat 1 expected at 10.50s -> hit at 10.47s (-30ms -> Perfeito)
    engine.advance(10.47);
    const hit1 = engine.registerHit("kick", 100, 10.47);
    expect(hit1.completedStep).toBe(true);
    expect(hit1.judgment).toBe("perfect");
    expect(engine.status).toBe("playing");

    // Cross beat 1 -> must NOT freeze because beat 1 was already hit
    engine.advance(10.6);
    expect(engine.status).toBe("playing");
    expect(engine.playheadBeat).toBeCloseTo(1.2, 3);

    // Beat 2 expected at 11.00s -> hit at 10.92s (-80ms -> Bom)
    engine.advance(10.92);
    const hit2 = engine.registerHit("snare", 100, 10.92);
    expect(hit2.completedStep).toBe(true);
    expect(hit2.judgment).toBe("good");
    expect(engine.status).toBe("playing");

    // Beat 3 expected at 11.50s -> hit at 11.37s (-130ms -> Ruim)
    engine.advance(11.37);
    const hit3 = engine.registerHit("kick", 100, 11.37);
    expect(hit3.completedStep).toBe(true);
    expect(hit3.judgment).toBe("poor");
    expect(engine.status).toBe("playing");

    // Complete bar -> 100% accuracy (all 3 hit: 1 perfect, 1 good, 1 poor, 0 miss -> Platinum!)
    engine.advance(12.1);
    const report = engine.snapshot().lastPassReport!;
    expect(report.mode).toBe("together");
    expect(report.perfect).toBe(1);
    expect(report.good).toBe(1);
    expect(report.poor).toBe(1);
    expect(report.miss).toBe(0);
    expect(report.accuracy).toBe(100);
    expect(report.stars).toBe(3);
    expect(report.platinum).toBe(true);
  });

  it("Junto: keeps real delay clock running while waiting on Hit Line (late past Ruim -> Errou) and resets temporal anchor for the next note", () => {
    const passage = makePassage(
      [
        { bar: 0, beatInBar: 1, piece: "snare" }, // beat 1 -> expected at 0.50s
        { bar: 0, beatInBar: 3, piece: "kick" },  // beat 3 -> musical interval = 2 beats = 1.00s after beat 1!
      ],
      1,
      120,
    );
    const engine = new WaitModeEngine(passage, {
      chordMode: "together",
      hitWindowPreset: "adult",
      metronome: true,
    });
    engine.play(0);

    // Metronome schedules beat 0 while playing before beat 1
    const clicksBefore = engine.collectMetronomeClicks(0, 0.1);
    expect(clicksBefore.length).toBe(1);
    expect(clicksBefore[0].accent).toBe(true);

    // Advance past beat 1 without hitting snare -> freezes precisely on beat 1 (expectedSec = 0.50s)
    const changed = engine.advance(0.6);
    expect(changed).toBe(true);
    expect(engine.status).toBe("waiting");
    expect(engine.playheadBeat).toBe(1);
    expect(engine.snapshot().pendingPieces).toEqual(["snare"]);

    // Metronome yields zero clicks while frozen in wait state
    expect(engine.collectMetronomeClicks(0.6, 0.15)).toEqual([]);

    // Wrong piece does not release wait; ultra-low velocity is rejected
    expect(engine.registerHit("snare", 5, 1.0).accepted).toBe(false);
    expect(engine.registerHit("kick", 100, 1.1).releasedWait).toBe(false);
    expect(engine.status).toBe("waiting");

    // Playing snare at t = 2.50s (2000ms late!) -> releases wait, but counts as Errou (miss)!
    const res = engine.registerHit("snare", 95, 2.5);
    expect(res.releasedWait).toBe(true);
    expect(res.completedStep).toBe(true);
    expect(res.judgment).toBe("miss");
    expect(res.deltaMs).toBe(2000);
    expect(engine.status).toBe("playing");
    expect(engine.snapshot().missedStepIds.size).toBe(1);

    // ANCHOR RESET VERIFICATION:
    // Musical interval between beat 1 and beat 3 at 120 BPM is (3 - 1) * 0.5s = 1.00s.
    // Because we hit beat 1 at t = 2.50s, beat 3 must now arrive at EXACTLY t = 3.50s!
    engine.advance(2.75); // +0.25s = +0.5 beats -> beat 1.5
    expect(engine.playheadBeat).toBeCloseTo(1.5, 3);
    engine.advance(2.95); // beat 1.9 -> beat 2 click inside lookahead at t = 3.00s
    const resumedClicks = engine.collectMetronomeClicks(2.95, 0.15);
    expect(resumedClicks.length).toBe(1);
    expect(resumedClicks[0].beat).toBe(2);
    expect(resumedClicks[0].whenSec).toBeCloseTo(3.0, 3);

    // Hit beat 3 right at t = 3.49s (-10ms from 3.50s!) -> Perfeito!
    engine.advance(3.49);
    const hit2 = engine.registerHit("kick", 100, 3.49);
    expect(hit2.completedStep).toBe(true);
    expect(hit2.judgment).toBe("perfect");
    expect(Math.abs(hit2.deltaMs!)).toBeLessThanOrEqual(15);

    // Finish bar (1 beat = 0.50s left -> ends at t = 4.00s) -> 1 hit + 1 miss = 50% (1 star)
    engine.advance(4.1);
    const report = engine.snapshot().lastPassReport!;
    expect(report.perfect).toBe(1);
    expect(report.miss).toBe(1);
    expect(report.accuracy).toBe(50);
    expect(report.stars).toBe(1);
    expect(report.platinum).toBe(false);
  });

  it("Junto: still judges Perfeito/Bom/Ruim if hit shortly after crossing Hit Line", () => {
    const passage = makePassage([{ bar: 0, beatInBar: 1, piece: "snare" }], 1, 120);
    const engine = new WaitModeEngine(passage, { chordMode: "together", hitWindowPreset: "adult" });
    engine.play(0);

    // Crosses beat 1 (expected 0.50s) at t = 0.52s -> freezes waiting with expectedSec = 0.50s
    engine.advance(0.52);
    expect(engine.status).toBe("waiting");

    // Hit at t = 0.58s (+80ms late -> Bom!)
    const hit = engine.registerHit("snare", 100, 0.58);
    expect(hit.releasedWait).toBe(true);
    expect(hit.judgment).toBe("good");
    expect(hit.deltaMs).toBe(80);
  });

  it("Junto: requires multi-piece chords within togetherWindowSec", () => {
    const chord = makePassage(
      [
        { bar: 0, beatInBar: 1, piece: "kick" },
        { bar: 0, beatInBar: 1.01, piece: "hihat_closed" },
      ],
      1,
      120,
    );

    const together = new WaitModeEngine(chord, { chordMode: "together", togetherWindowSec: 0.16 });
    together.play(0);
    together.advance(0.6);
    expect(together.status).toBe("waiting");

    // 300ms apart -> kick expires, does NOT release
    expect(together.registerHit("kick", 100, 1.0).releasedWait).toBe(false);
    expect(together.registerHit("hihat_closed", 100, 1.3).releasedWait).toBe(false);
    expect(together.status).toBe("waiting");

    // 80ms apart -> completes and releases (late past 160ms -> judged miss)
    expect(together.registerHit("kick", 100, 2.0).releasedWait).toBe(false);
    const second = together.registerHit("hihat_closed", 100, 2.08);
    expect(second.releasedWait).toBe(true);
    expect(second.judgment).toBe("miss");
    expect(together.status).toBe("playing");
  });

  it("Livre: runs continuously without pausing, auto-marks skipped notes as Errou, and awards stars/platinum", () => {
    const passage = makePassage(
      [
        { bar: 0, beatInBar: 1, piece: "snare" }, // 0.50s
        { bar: 0, beatInBar: 2, piece: "kick" },  // 1.00s
        { bar: 0, beatInBar: 3, piece: "snare" }, // 1.50s
      ],
      1,
      120,
    );

    const free = new WaitModeEngine(passage, { chordMode: "free", hitWindowPreset: "adult", metronome: true });
    free.play(0);

    // Skip beat 1 completely -> playhead NEVER freezes!
    free.advance(0.6);
    expect(free.status).toBe("playing");
    expect(free.playheadBeat).toBeCloseTo(1.2, 3);
    expect(free.snapshot().missedStepIds.size).toBe(0); // +100ms late is still within 160ms Ruim window

    // Advance to 0.70s (+200ms past beat 1 -> exceeds 160ms Ruim window -> auto-miss!)
    free.advance(0.7);
    expect(free.status).toBe("playing");
    expect(free.snapshot().missedStepIds.size).toBe(1);
    expect(free.snapshot().lastJudgment).toBe("miss");

    // Hit beat 2 slightly late at 1.03s (+30ms -> Perfeito)
    free.advance(1.03);
    const hit2 = free.registerHit("kick", 100, 1.03);
    expect(hit2.completedStep).toBe(true);
    expect(hit2.judgment).toBe("perfect");

    // Hit beat 3 slightly late at 1.62s (+120ms -> Ruim)
    free.advance(1.62);
    const hit3 = free.registerHit("snare", 100, 1.62);
    expect(hit3.completedStep).toBe(true);
    expect(hit3.judgment).toBe("poor");

    // Complete bar -> 2 hits / 3 total = 67% -> 2 stars!
    free.advance(2.1);
    const report = free.snapshot().lastPassReport!;
    expect(report.mode).toBe("free");
    expect(report.perfect).toBe(1);
    expect(report.poor).toBe(1);
    expect(report.miss).toBe(1);
    expect(report.accuracy).toBe(67);
    expect(report.stars).toBe(2);
    expect(report.platinum).toBe(false);

    // Second pass in Livre hitting all 3 notes -> 100% Platinum!
    // Playhead wrapped to beat 0.2 (0.10s into bar) at t = 2.10s -> beat 1 at 2.50s, beat 2 at 3.00s, beat 3 at 3.50s
    free.advance(2.5);
    expect(free.registerHit("snare", 100, 2.5).judgment).toBe("perfect");
    free.advance(3.0);
    expect(free.registerHit("kick", 100, 3.0).judgment).toBe("perfect");
    free.advance(3.5);
    expect(free.registerHit("snare", 100, 3.5).judgment).toBe("perfect");
    free.advance(4.1);
    const report2 = free.snapshot().lastPassReport!;
    expect(report2.passNumber).toBe(2);
    expect(report2.accuracy).toBe(100);
    expect(report2.stars).toBe(3);
    expect(report2.platinum).toBe(true);
  });

  it("ignores disabled pieces and auto-releases wait when the awaited piece is muted", () => {
    const passage = makePassage(
      [
        { bar: 0, beatInBar: 1, piece: "crash" },
        { bar: 0, beatInBar: 2, piece: "snare" },
      ],
      1,
      120,
    );
    const engine = new WaitModeEngine(passage, {
      chordMode: "together",
      enabledPieces: new Set<PieceId>(["snare"]),
    });
    engine.play(0);

    // Beat 1 (crash is muted) is skipped without freezing; beat 2 (snare) freezes
    engine.advance(1.2);
    expect(engine.status).toBe("waiting");
    expect(engine.playheadBeat).toBe(2);
    expect(engine.snapshot().pendingPieces).toEqual(["snare"]);

    // Muting snare while waiting immediately releases playhead
    engine.setPieceEnabled("snare", false, 1.5);
    expect(engine.status).toBe("playing");
    engine.advance(1.75);
    expect(engine.playheadBeat).toBeCloseTo(2.5, 3);
  });

  it("filters notes cleanly by beginner, intermediate, and full difficulty", () => {
    const passage = makePassage(
      [
        { bar: 0, beatInBar: 0, piece: "kick", vel: 110 },
        { bar: 0, beatInBar: 0.25, piece: "snare", vel: 30 }, // ghost 16th
        { bar: 0, beatInBar: 0.5, piece: "tom_high", vel: 95 },
        { bar: 0, beatInBar: 1, piece: "hihat_pedal", vel: 85 },
      ],
      1,
      120,
    );

    const beginner = new WaitModeEngine(passage, { difficulty: "beginner" });
    const beginnerReq = beginner.currentPage.steps.flatMap((s) => s.required);
    expect(beginnerReq).toEqual(["kick"]);

    const intermediate = new WaitModeEngine(passage, { difficulty: "intermediate" });
    const intermediateReq = intermediate.currentPage.steps.flatMap((s) => s.required);
    expect(intermediateReq).toEqual(["kick", "tom_high"]);

    const full = new WaitModeEngine(passage, { difficulty: "full" });
    const fullReq = full.currentPage.steps.flatMap((s) => s.required);
    expect(fullReq).toEqual(["kick", "snare", "tom_high", "hihat_pedal"]);
  });

  it("auto-paginates long passages and loops back to page 0 after the final page", () => {
    const passage = makePassage(
      [
        { bar: 0, beatInBar: 1, piece: "kick" },
        { bar: 2, beatInBar: 1, piece: "snare" },
      ],
      4, // 4 bars -> 2 pages of 2 bars (8 beats each)
      120,
    );
    const engine = new WaitModeEngine(passage, { barsPerPage: 2, chordMode: "together" });
    expect(engine.pages).toHaveLength(2);
    expect(engine.pageIndex).toBe(0);

    engine.play(0);
    // Hit page 0 note on beat 1 (0.5s), then advance past beat 8 (4.0s)
    engine.advance(0.47);
    engine.registerHit("kick", 100, 0.47);
    engine.advance(4.1); // 8.2 beats -> enters page 1 at beat 0.2
    expect(engine.pageIndex).toBe(1);
    expect(engine.status).toBe("playing");

    // Hit page 1 note on pageBeat 1 (4.5s), then advance past end of page 1 (8.0s)
    engine.advance(4.47);
    engine.registerHit("snare", 100, 4.47);
    engine.advance(8.1); // wraps cleanly back to page 0!
    expect(engine.pageIndex).toBe(0);
    expect(engine.status).toBe("playing");
    expect(engine.snapshot().completedStepIds.size).toBe(0);
  });

  it("extracts expanded unrolled bars accurately from compact repeat blocks (3x / 2x)", () => {
    const score: Score = {
      version: 1,
      title: "Sad But True",
      bpm: 89,
      timeSignature: [4, 4],
      audio: { drums: null, backing: null },
      sections: [{ id: "intro", name: "Intro B", startBar: 0, barCount: 8, kind: "groove" }],
      notes: [
        { bar: 0, t: 0, piece: "kick", vel: 100 },
        { bar: 1, t: 0, piece: "kick", vel: 100 },
        { bar: 2, t: 0, piece: "kick", vel: 100 },
        { bar: 3, t: 0, piece: "tom_high", vel: 100 },
        { bar: 4, t: 0, piece: "snare", vel: 100 },
        { bar: 5, t: 0, piece: "snare", vel: 100 },
        { bar: 6, t: 0, piece: "crash", vel: 100 },
        { bar: 7, t: 0, piece: "ride", vel: 100 },
      ],
    };

    const bars = barsFromScore(score);
    const compact = layoutSheet(bars, "compact");
    const ends = measureEndBars(compact);

    expect(compact.measures.map((m) => m.repeatText)).toEqual(["3x", null, "2x", null, null]);
    expect(compact.measures.map((m) => m.source)).toEqual([0, 3, 4, 6, 7]);
    expect(ends).toEqual([2, 3, 5, 6, 7]);

    const passage = extractWaitPassage({
      title: score.title,
      score,
      startBar: compact.measures[2].source,
      endBar: ends[4],
      bpm: 89,
    });
    expect(passage.sourceStartBar).toBe(4);
    expect(passage.sourceEndBar).toBe(7);
    expect(passage.barCount).toBe(4);
    expect(formatBarRangeLabel(passage)).toBe("Comp. 5–8");
    expect(passage.notes.map((n) => ({ bar: n.bar, piece: n.piece }))).toEqual([
      { bar: 0, piece: "snare" },
      { bar: 1, piece: "snare" },
      { bar: 2, piece: "crash" },
      { bar: 3, piece: "ride" },
    ]);

    const threeX = extractWaitPassage({
      title: score.title,
      score,
      startBar: compact.measures[0].source,
      endBar: ends[0],
    });
    expect(threeX.barCount).toBe(3);
    expect(threeX.notes.map((n) => n.bar)).toEqual([0, 1, 2]);
  });

  it("shares identical 1:1 horizontal beat-to-track coordinates for grid and 5-line staff", () => {
    const lines = buildPageGridLines(2, 4, 5);
    const barLines = lines.filter((l) => l.kind === "bar");
    expect(barLines.map((l) => l.barNumber)).toEqual([5, 6, null]);
    expect(barLines[0].ratio).toBeCloseTo(beatToTrackRatio(0, 8), 6);
    expect(barLines[1].ratio).toBeCloseTo(beatToTrackRatio(4, 8), 6);
    expect(barLines[2].ratio).toBeCloseTo(beatToTrackRatio(8, 8), 6);
    expect(beatToTrackRatio(2, 8)).toBeGreaterThan(beatToTrackRatio(0, 8));
    expect(beatToTrackRatio(2, 8)).toBeLessThan(beatToTrackRatio(4, 8));
  });

  it("computes pass accuracy and converts pass report to SessionSummary cleanly", () => {
    expect(computeWaitPassAccuracy({ perfect: 4, good: 0, poor: 0, miss: 0 })).toBe(100);
    expect(computeWaitPassAccuracy({ perfect: 2, good: 1, poor: 1, miss: 0 })).toBe(100);
    expect(computeWaitPassAccuracy({ perfect: 2, good: 0, poor: 1, miss: 1 })).toBe(75);
    expect(computeWaitPassAccuracy({ perfect: 0, good: 0, poor: 0, miss: 4 })).toBe(0);

    const summary = waitPassToSessionSummary({
      passNumber: 1,
      cycle: 0,
      mode: "together",
      bpm: 120,
      totalSteps: 4,
      perfect: 2,
      good: 1,
      poor: 1,
      miss: 0,
      fluentSteps: 3,
      waitedSteps: 1,
      wrongHits: 0,
      accuracy: 100,
      stars: 3,
      platinum: true,
      averageMs: 12,
      jitterMs: 14,
    });
    expect(summary.accuracy).toBe(100);
    expect(summary.perfect).toBe(2);
    expect(summary.good).toBe(1);
    expect(summary.poor).toBe(1);
    expect(summary.miss).toBe(0);
    expect(summary.jitterMs).toBe(14);
  });

  it("converts every Learn curriculum lesson cleanly into a WaitPassage with sticking", () => {
    for (const lesson of STARTER_CURRICULUM.lessons) {
      const passage = lessonToWaitPassage(lesson);
      expect(passage.title).toBe(lesson.title);
      expect(passage.bpm).toBe(lesson.bpmMin);
      expect(passage.barCount).toBe(lesson.bars);
      expect(passage.notes.length).toBeGreaterThan(0);
      expect(passage.notes.some((n) => n.hand != null) || passage.notes.every((n) => n.piece === "kick" || n.piece === "hihat_pedal")).toBe(true);
    }
  });
});
