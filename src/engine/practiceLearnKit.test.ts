import { describe, expect, it } from "vitest";
import {
  canAdvanceRoadmapAtBpm,
  resolvePracticeTempoGoal,
  seedAdaptiveTempo,
  stepAdaptiveTempo,
  syncAdaptiveTempoBpm,
} from "./practiceLearnKit";
import { WaitModeEngine } from "./waitMode";
import type { WaitPassage } from "./waitPassage";

function simplePassage(bpm = 120): WaitPassage {
  return {
    title: "Groove Teste",
    bpm,
    beatsPerBar: 4,
    beatUnit: 4,
    sourceStartBar: 0,
    sourceEndBar: 0,
    barCount: 1,
    notes: [
      { bar: 0, beatInBar: 0, absBeat: 0, piece: "kick", vel: 110 },
      { bar: 0, beatInBar: 2, absBeat: 2, piece: "snare", vel: 105 },
    ],
  };
}

describe("WaitModeEngine — Call & Response (Ouça e Repita)", () => {
  it("alternates listen (even) and play (odd) cycles, emits guide hits only on listen, and flows without waiting on listen", () => {
    const engine = new WaitModeEngine(simplePassage(120), {
      chordMode: "together",
      startMode: "immediate",
      callResponse: true,
    });
    engine.play(0);

    expect(engine.callResponse).toBe(true);
    expect(engine.callPhase).toBe("listen");

    // Lookahead at beat 0 (120 BPM = 2 beats/sec -> 0.1s lookahead = 0.2 beats) schedules kick at beat 0.
    const hits0 = engine.collectGuideHits(0, 0.1);
    expect(hits0).toHaveLength(1);
    expect(hits0[0]).toMatchObject({ piece: "kick", vel: 110, whenSec: 0 });
    // Repeating at the same instant must not double-schedule.
    expect(engine.collectGuideHits(0, 0.1)).toHaveLength(0);

    // Advancing through beat 0..2 in `together` mode must NOT pause during the listen cycle.
    engine.advance(1.0); // beat 2.0 (snare)
    expect(engine.status).toBe("playing");
    expect(engine.callPhase).toBe("listen");

    // Guide hit at beat 2 is scheduled smoothly.
    const hits2 = engine.collectGuideHits(1.0, 0.1);
    expect(hits2).toHaveLength(1);
    expect(hits2[0]).toMatchObject({ piece: "snare", vel: 105 });

    // Stray player hits during listen cycle do not dirty wrongHits or misses.
    const stray = engine.registerHit("crash", 100, 1.05);
    expect(stray.matchedStepId).toBeNull();
    expect(engine.snapshot().challenge.wrongHits).toBe(0);

    // Advance into cycle 1 (beat 4.0 -> play turn!).
    engine.advance(2.0);
    expect(engine.callPhase).toBe("play");
    expect(engine.collectGuideHits(2.0, 0.5)).toHaveLength(0);

    // At cycle 1 beat 0 (continuous beat 4.0), `together` mode pauses waiting for kick!
    engine.advance(2.01);
    expect(engine.status).toBe("waiting");
    expect(engine.snapshot().pendingPieces).toEqual(["kick"]);
  });

  it("counts only played cycles toward targetCycles in Call & Response mode", () => {
    const engine = new WaitModeEngine(simplePassage(120), {
      chordMode: "free",
      startMode: "immediate",
      callResponse: true,
      targetCycles: 2,
    });
    engine.play(0);

    // Cycle 0 (listen: beats 0..4 -> t = 0..2s)
    engine.advance(1.99);
    engine.advance(2.05); // enters cycle 1 (play: beats 4..8 -> t = 2..4s)
    expect(engine.snapshot().completedPasses).toBe(0);

    // Play cycle 1 hits: kick at beat 4 (t=2.0), snare at beat 6 (t=3.0)
    engine.registerHit("kick", 100, 2.05);
    engine.advance(3.0);
    engine.registerHit("snare", 100, 3.0);
    engine.advance(4.05); // completes play cycle 1, enters listen cycle 2 (beats 8..12)
    expect(engine.snapshot().completedPasses).toBe(1);
    expect(engine.status).toBe("playing");
    expect(engine.callPhase).toBe("listen");

    // Listen cycle 2 (t = 4..6s) must not increment completedPasses or finish challenge.
    engine.advance(6.02); // enters play cycle 3 (beats 12..16 -> t = 6..8s)
    expect(engine.snapshot().completedPasses).toBe(1);
    expect(engine.status).toBe("playing");
    expect(engine.callPhase).toBe("play");

    // Play cycle 3 hits: kick at beat 12 (t=6.0), snare at beat 14 (t=7.0)
    engine.registerHit("kick", 100, 6.02);
    engine.advance(7.0);
    engine.registerHit("snare", 100, 7.0);
    engine.advance(8.05); // completes play cycle 3 -> 2 played laps reached!
    expect(engine.snapshot().completedPasses).toBe(2);
    expect(engine.status).toBe("finished");
    expect(engine.snapshot().challengeResult?.accuracy).toBe(100);
  });

  it("enters count-in instead of armed when startMode is first-hit and callResponse is active", () => {
    const engine = new WaitModeEngine(simplePassage(120), {
      startMode: "first-hit",
      callResponse: true,
    });
    engine.play(1.0);
    expect(engine.status).toBe("counting_in");
  });

  it("inserts a timed AudioContext pause between Listen and Play turns when callResponsePause is set", () => {
    // 120 BPM = 0.5s/beat; 1-bar passage = 4 beats + 2-beat pause = 6-beat stride (3.0s per cycle)
    const engine = new WaitModeEngine(simplePassage(120), {
      chordMode: "free",
      startMode: "immediate",
      callResponse: true,
      callResponsePause: "2-beats",
    });
    engine.play(0);
    expect(engine.callPhase).toBe("listen");

    // Advance into the 2-beat rest gap right after the 4-beat demo (beat 4.2 = t 2.1s)
    engine.advance(2.1);
    expect(engine.callPhase).toBe("pause");
    expect(engine.callPauseBeatsLeft).toBe(2);
    expect(engine.callNextTurn).toBe("play");

    // Second beat of pause (beat 5.2 = t 2.6s)
    engine.advance(2.6);
    expect(engine.callPhase).toBe("pause");
    expect(engine.callPauseBeatsLeft).toBe(1);

    // Cross into the player's turn (beat 6.1 = t 3.05s)
    engine.advance(3.05);
    expect(engine.callPhase).toBe("play");
    expect(engine.callPauseBeatsLeft).toBe(0);
  });

  it("schedules guide drum hits during regular playback when guideAudio is toggled ON", () => {
    const engine = new WaitModeEngine(simplePassage(120), {
      chordMode: "free",
      startMode: "immediate",
      callResponse: false,
      guideAudio: false,
    });
    engine.play(0);
    expect(engine.collectGuideHits(0, 0.25)).toHaveLength(0);

    engine.setGuideAudio(true);
    const hits = engine.collectGuideHits(0, 0.25);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0]?.piece).toBe("kick");
  });
});

describe("practiceLearnKit — Adaptive Tempo & Roadmap BPM Gate", () => {
  it("resolves sensible defaults for Drills/Songs and preserves explicit Roadmap rules", () => {
    const fallback = resolvePracticeTempoGoal(100);
    expect(fallback).toEqual({
      minBpm: 65,
      targetBpm: 100,
      requireTargetToAdvance: false,
    });

    const roadmap = resolvePracticeTempoGoal(90, {
      minBpm: 60,
      targetBpm: 90,
      requireTargetToAdvance: true,
    });
    expect(roadmap).toEqual({
      minBpm: 60,
      targetBpm: 90,
      requireTargetToAdvance: true,
    });
  });

  it("ramps BPM up after 2 consecutive passes and lowers after 2 misses using learn/tempo", () => {
    const goal = resolvePracticeTempoGoal(90, { minBpm: 60, targetBpm: 90, requireTargetToAdvance: true });
    let state = seedAdaptiveTempo(goal, 90);
    expect(state.bpm).toBeLessThan(90);
    expect(state.bpm).toBeGreaterThanOrEqual(60);

    const firstPass = stepAdaptiveTempo(state, true);
    expect(firstPass.move).toBe("held");
    state = firstPass.state;

    const secondPass = stepAdaptiveTempo(state, true);
    expect(secondPass.move).toBe("raised");
    expect(secondPass.state.bpm).toBeGreaterThan(state.bpm);
    state = secondPass.state;

    const firstMiss = stepAdaptiveTempo(state, false);
    expect(firstMiss.move).toBe("held");
    const secondMiss = stepAdaptiveTempo(firstMiss.state, false);
    expect(secondMiss.move).toBe("lowered");
    expect(secondMiss.state.bpm).toBeLessThan(state.bpm);

    const synced = syncAdaptiveTempoBpm(secondMiss.state, 82);
    expect(synced.bpm).toBe(82);
    expect(synced.successRun).toBe(0);
    expect(synced.missRun).toBe(0);
  });

  it("blocks Roadmap advancement strictly below targetBpm and allows at/above targetBpm", () => {
    const roadmapGoal = { minBpm: 60, targetBpm: 90, requireTargetToAdvance: true };
    expect(canAdvanceRoadmapAtBpm(60, roadmapGoal)).toBe(false);
    expect(canAdvanceRoadmapAtBpm(89, roadmapGoal)).toBe(false);
    expect(canAdvanceRoadmapAtBpm(90, roadmapGoal)).toBe(true);
    expect(canAdvanceRoadmapAtBpm(95, roadmapGoal)).toBe(true);

    const drillGoal = { minBpm: 60, targetBpm: 90, requireTargetToAdvance: false };
    expect(canAdvanceRoadmapAtBpm(60, drillGoal)).toBe(true);
    expect(canAdvanceRoadmapAtBpm(60, null)).toBe(true);
  });
});
