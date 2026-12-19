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

describe("WaitModeEngine", () => {
  it("advances continuously without freezing when hits arrive on time within the early window", () => {
    const passage = makePassage(
      [
        { bar: 0, beatInBar: 1, piece: "kick" },
        { bar: 0, beatInBar: 2, piece: "snare" },
      ],
      1,
      120, // 2 beats/sec -> beat 1 at 0.5s, beat 2 at 1.0s
    );
    const engine = new WaitModeEngine(passage);
    engine.play(10.0);

    // Move to 0.45s (beat 0.9 -> 0.05s before beat 1, inside 0.14s early window)
    engine.advance(10.45);
    expect(engine.status).toBe("playing");
    const hit1 = engine.registerHit("kick", 100, 10.45);
    expect(hit1.completedStep).toBe(true);

    // Cross beat 1 -> must NOT freeze because beat 1 was already hit
    engine.advance(10.6);
    expect(engine.status).toBe("playing");
    expect(engine.playheadBeat).toBeCloseTo(1.2, 3);
  });

  it("freezes playhead on missed column, pauses metronome, and resumes once the required piece is played", () => {
    const passage = makePassage(
      [
        { bar: 0, beatInBar: 1, piece: "snare" },
        { bar: 0, beatInBar: 3, piece: "kick" },
      ],
      1,
      120,
    );
    const engine = new WaitModeEngine(passage, { metronome: true });
    engine.play(0);

    // Metronome schedules beat 0 while playing before beat 1
    const clicksBefore = engine.collectMetronomeClicks(0, 0.1);
    expect(clicksBefore.length).toBe(1);
    expect(clicksBefore[0].accent).toBe(true);

    // Advance past beat 1 without hitting snare -> freezes precisely on beat 1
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

    // Playing snare releases wait and resumes playhead + metronome
    const res = engine.registerHit("snare", 95, 1.5);
    expect(res.releasedWait).toBe(true);
    expect(res.completedStep).toBe(true);
    expect(engine.status).toBe("playing");

    engine.advance(1.75); // +0.25s = +0.5 beats -> beat 1.5
    expect(engine.playheadBeat).toBeCloseTo(1.5, 3);
    engine.advance(1.95); // beat 1.9 -> beat 2 falls inside 0.15s lookahead
    const resumedClicks = engine.collectMetronomeClicks(1.95, 0.15);
    expect(resumedClicks.length).toBe(1);
    expect(resumedClicks[0].beat).toBe(2);
    expect(resumedClicks[0].whenSec).toBeCloseTo(2.0, 3);
  });

  it("distinguishes Livre (free) and Junto (together) chord modes", () => {
    const chord = makePassage(
      [
        { bar: 0, beatInBar: 1, piece: "kick" },
        { bar: 0, beatInBar: 1.01, piece: "hihat_closed" }, // grouped within chord tolerance
      ],
      1,
      120,
    );

    // Free mode: slow sequential hits still complete the column
    const free = new WaitModeEngine(chord, { chordMode: "free" });
    free.play(0);
    free.advance(0.6);
    expect(free.status).toBe("waiting");
    expect(free.snapshot().pendingPieces).toEqual(["kick", "hihat_closed"]);

    expect(free.registerHit("kick", 100, 1.0).releasedWait).toBe(false);
    expect(free.snapshot().satisfiedPieces).toEqual(["kick"]);
    expect(free.snapshot().pendingPieces).toEqual(["hihat_closed"]);

    // 1.5 seconds later -> still releases in Free mode
    expect(free.registerHit("hihat_closed", 100, 2.5).releasedWait).toBe(true);
    expect(free.status).toBe("playing");

    // Together mode: requires both pieces within 160ms
    const together = new WaitModeEngine(chord, { chordMode: "together", togetherWindowSec: 0.16 });
    together.play(0);
    together.advance(0.6);
    expect(together.status).toBe("waiting");

    // 300ms apart -> kick expires, does NOT release
    expect(together.registerHit("kick", 100, 1.0).releasedWait).toBe(false);
    expect(together.registerHit("hihat_closed", 100, 1.3).releasedWait).toBe(false);
    expect(together.status).toBe("waiting");

    // 80ms apart -> completes and releases
    expect(together.registerHit("kick", 100, 2.0).releasedWait).toBe(false);
    expect(together.registerHit("hihat_closed", 100, 2.08).releasedWait).toBe(true);
    expect(together.status).toBe("playing");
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
    const engine = new WaitModeEngine(passage, { barsPerPage: 2 });
    expect(engine.pages).toHaveLength(2);
    expect(engine.pageIndex).toBe(0);

    engine.play(0);
    // Hit page 0 note on beat 1 (0.5s), then advance past beat 8 (4.0s)
    engine.advance(0.45);
    engine.registerHit("kick", 100, 0.45);
    engine.advance(4.1); // 8.2 beats -> enters page 1 at beat 0.2
    expect(engine.pageIndex).toBe(1);
    expect(engine.status).toBe("playing");

    // Hit page 1 note on pageBeat 1 (4.5s), then advance past end of page 1 (8.0s)
    engine.advance(4.45);
    engine.registerHit("snare", 100, 4.45);
    engine.advance(8.1); // wraps cleanly back to page 0!
    expect(engine.pageIndex).toBe(0);
    expect(engine.status).toBe("playing");
    expect(engine.snapshot().completedStepIds.size).toBe(0);
  });

  it("extracts expanded unrolled bars accurately from compact repeat blocks (3x / 2x)", () => {
    // Score with: bars 0..2 identical (3x), bar 3 unique, bars 4..5 identical (2x), bars 6..7 unique
    const score: Score = {
      version: 1,
      title: "Sad But True",
      bpm: 89,
      timeSignature: [4, 4],
      audio: { drums: null, backing: null },
      sections: [{ id: "intro", name: "Intro B", startBar: 0, barCount: 8, kind: "groove" }],
      notes: [
        // 3x block (bars 0, 1, 2)
        { bar: 0, t: 0, piece: "kick", vel: 100 },
        { bar: 1, t: 0, piece: "kick", vel: 100 },
        { bar: 2, t: 0, piece: "kick", vel: 100 },
        // Normal bar 3
        { bar: 3, t: 0, piece: "tom_high", vel: 100 },
        // 2x block (bars 4, 5)
        { bar: 4, t: 0, piece: "snare", vel: 100 },
        { bar: 5, t: 0, piece: "snare", vel: 100 },
        // Normal bars 6, 7
        { bar: 6, t: 0, piece: "crash", vel: 100 },
        { bar: 7, t: 0, piece: "ride", vel: 100 },
      ],
    };

    const bars = barsFromScore(score);
    const compact = layoutSheet(bars, "compact");
    const ends = measureEndBars(compact);

    // Visual cells: [0: 3x (0..2), 1: bar 3 (3..3), 2: 2x (4..5), 3: bar 6 (6..6), 4: bar 7 (7..7)]
    expect(compact.measures.map((m) => m.repeatText)).toEqual(["3x", null, "2x", null, null]);
    expect(compact.measures.map((m) => m.source)).toEqual([0, 3, 4, 6, 7]);
    expect(ends).toEqual([2, 3, 5, 6, 7]);

    // Selecting visual cells 2..4 (2x + 2 normal bars) resolves to unrolled bars 4..7 (4 bars)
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

    // Selecting only the 3x visual cell resolves to all 3 unrolled bars (0..2)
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

  it("emits pass completion reports with fluent vs waited accuracy for Learn and Drills", () => {
    expect(computeWaitPassAccuracy({ totalSteps: 4, fluentSteps: 4, waitedSteps: 0, wrongHits: 0 })).toBe(100);
    expect(computeWaitPassAccuracy({ totalSteps: 4, fluentSteps: 0, waitedSteps: 4, wrongHits: 0 })).toBe(85);
    expect(computeWaitPassAccuracy({ totalSteps: 4, fluentSteps: 2, waitedSteps: 2, wrongHits: 4 })).toBeLessThan(70);

    const passage = makePassage(
      [
        { bar: 0, beatInBar: 1, piece: "snare" },
        { bar: 0, beatInBar: 3, piece: "snare" },
      ],
      1,
      120,
    );
    const engine = new WaitModeEngine(passage, { barsPerPage: 1 });
    engine.play(0);

    // Step 1: hit fluently inside early window (beat 1 = 0.5s)
    engine.advance(0.45);
    engine.registerHit("snare", 100, 0.45);

    // Step 2: let playhead pause & wait at beat 3 (1.5s), then hit
    engine.advance(1.6);
    expect(engine.status).toBe("waiting");
    engine.registerHit("snare", 100, 1.8);

    // Advance past end of bar (1 beat left = 0.5s -> at t = 2.4s wraps to page 0)
    engine.advance(2.4);
    const snap = engine.snapshot();
    expect(snap.completedPasses).toBe(1);
    expect(snap.lastPassReport).toEqual({
      passNumber: 1,
      bpm: 120,
      totalSteps: 2,
      fluentSteps: 1,
      waitedSteps: 1,
      wrongHits: 0,
      accuracy: 93,
    });

    const summary = waitPassToSessionSummary(snap.lastPassReport!);
    expect(summary.accuracy).toBe(93);
    expect(summary.perfect).toBe(1);
    expect(summary.good).toBe(1);
    expect(summary.miss).toBe(0);
  });

  it("converts every Learn curriculum lesson cleanly into a WaitPassage with sticking", () => {
    for (const lesson of STARTER_CURRICULUM.lessons) {
      const passage = lessonToWaitPassage(lesson);
      expect(passage.title).toBe(lesson.title);
      expect(passage.bpm).toBe(lesson.bpmMin);
      expect(passage.barCount).toBe(lesson.bars);
      expect(passage.notes.length).toBeGreaterThan(0);
      expect(passage.notes.some((n) => n.hand != null)).toBe(true);
    }
  });
});
