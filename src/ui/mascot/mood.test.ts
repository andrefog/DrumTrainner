import { describe, expect, it } from "vitest";
import {
  FRUSTRATED_MS,
  METER_MAX,
  METER_MIN,
  METER_START,
  MISS_COOLDOWN_MS,
  MOOD_MIN_JUDGED,
  MOOD_WINDOW_SEC,
  PLAY_MASCOTS,
  initialMeter,
  initialRollingMood,
  meterExpression,
  meterZone,
  migrateLegacyAvatarToMascot,
  pickPlayMascot,
  resolveMascotForSession,
  stepMeter,
  stepMood,
  stepRollingMoodWindow,
  summaryMascotExpression,
  initialMood,
} from "./mood";

function play(hits: number, misses: number, from = initialMeter()) {
  return stepMeter(from, hits, misses);
}

describe("mascot rock meter", () => {
  it("starts at 50 and ignores time when the counts do not change", () => {
    const start = initialMeter();
    expect(start.value).toBe(METER_START);
    expect(play(0, 0, start)).toEqual(start);
  });

  it("gains one point for a hit and loses one for a miss", () => {
    const hit = play(1, 0);
    expect(hit.value).toBe(51);
    const good = play(2, 0, hit);
    expect(good.value).toBe(52);
    expect(play(2, 1, good).value).toBe(51);
  });

  it("reaches rock in 40 hits from the start and clamps at 100", () => {
    expect(play(40, 0).value).toBe(90);
    expect(play(50, 0).value).toBe(METER_MAX);
    expect(play(80, 0).value).toBe(METER_MAX);
    const topped = play(50, 0);
    expect(play(51, 0, topped).value).toBe(METER_MAX);
    expect(play(51, 1, topped).value).toBe(99);
  });

  it("clamps at 0 and still accepts the next hit", () => {
    expect(play(0, 50).value).toBe(METER_MIN);
    expect(play(0, 80).value).toBe(METER_MIN);
    const empty = play(0, 50);
    expect(play(0, 51, empty).value).toBe(METER_MIN);
    expect(play(1, 50, empty).value).toBe(1);
  });

  it("climbs from empty to rock within 100 hits", () => {
    const empty = play(0, 50);
    expect(play(90, 50, empty).value).toBe(90);
    expect(meterExpression(play(90, 50, empty).value)).toBe("rock");
    expect(play(100, 50, empty).value).toBe(METER_MAX);
  });

  it("returns to 50 when the score is cleared", () => {
    const played = play(12, 4);
    expect(stepMeter(played, 0, 0)).toEqual({ value: METER_START, seenHits: 0, seenMisses: 0 });
  });

  it("maps the meter onto the same face bands", () => {
    expect(meterExpression(0)).toBe("nervous");
    expect(meterExpression(29)).toBe("nervous");
    expect(meterExpression(30)).toBe("normal");
    expect(meterExpression(50)).toBe("normal");
    expect(meterExpression(69)).toBe("normal");
    expect(meterExpression(70)).toBe("animated");
    expect(meterExpression(89)).toBe("animated");
    expect(meterExpression(90)).toBe("rock");
    expect(meterExpression(100)).toBe("rock");
  });

  it("colors the combo bar from the same zones", () => {
    expect(meterZone(50)).toBe("mid");
    expect(meterZone(29)).toBe("low");
    expect(meterZone(90)).toBe("high");
    expect(meterZone(100)).toBe("full");
  });
});

describe("play mascot mood", () => {
  it("shows frustrated for 2s, then the face of the current meter", () => {
    let clock = stepMood(initialMood(), 0, 80, 0);
    expect(clock.shown).toBe("animated");
    clock = stepMood(clock, 100, 79, 1);
    expect(clock.shown).toBe("frustrated");
    clock = stepMood(clock, 100 + FRUSTRATED_MS - 1, 79, 1);
    expect(clock.shown).toBe("frustrated");
    clock = stepMood(clock, 100 + FRUSTRATED_MS, 79, 1);
    expect(clock.shown).toBe("animated");
  });

  it("uses the meter after the miss face, even when the band moved", () => {
    let clock = stepMood(initialMood(), 0, 50, 0);
    clock = stepMood(clock, 50, 20, 1);
    expect(clock.shown).toBe("frustrated");
    clock = stepMood(clock, 50 + FRUSTRATED_MS, 20, 1);
    expect(clock.shown).toBe("nervous");
  });

  it("does not restart the miss face on every miss in a streak", () => {
    let clock = stepMood(initialMood(), 0, 80, 0);
    clock = stepMood(clock, 0, 79, 1);
    clock = stepMood(clock, 400, 70, 3);
    expect(clock.shown).toBe("frustrated");
    expect(clock.holdUntil).toBe(FRUSTRATED_MS);
    clock = stepMood(clock, FRUSTRATED_MS, 70, 5);
    expect(clock.shown).toBe("animated");
    clock = stepMood(clock, FRUSTRATED_MS + 100, 69, 6);
    expect(clock.shown).toBe("normal");
    clock = stepMood(clock, MISS_COOLDOWN_MS, 68, 7);
    expect(clock.shown).toBe("frustrated");
  });

  it("picks across all nine registered play mascots", () => {
    expect(PLAY_MASCOTS).toHaveLength(9);
    expect(pickPlayMascot(() => 0)).toBe("liz");
    expect(pickPlayMascot(() => 1 / 9 + 0.01)).toBe("hedgehog");
    expect(pickPlayMascot(() => 4 / 9 + 0.01)).toBe("gwen");
    expect(pickPlayMascot(() => 5 / 9 + 0.01)).toBe("bunny");
    expect(pickPlayMascot(() => 6 / 9 + 0.01)).toBe("filipe");
    expect(pickPlayMascot(() => 7 / 9 + 0.01)).toBe("lion");
    expect(pickPlayMascot(() => 0.99)).toBe("tomas");
  });

  it("resolves fixed mascot choices and shuffles random ones", () => {
    expect(resolveMascotForSession("bunny", () => 0)).toBe("bunny");
    expect(resolveMascotForSession("tomas", () => 0.5)).toBe("tomas");
    expect(resolveMascotForSession("random", () => 0.99)).toBe("tomas");
  });

  it("migrates legacy emoji avatars cleanly to valid mascot choices", () => {
    expect(migrateLegacyAvatarToMascot("🦁", "kid")).toBe("lion");
    expect(migrateLegacyAvatarToMascot("🐱", "kid")).toBe("bunny");
    expect(migrateLegacyAvatarToMascot("🎸", "adult")).toBe("metalhead");
    expect(migrateLegacyAvatarToMascot("🥁", "adult")).toBe("daddy");
    expect(migrateLegacyAvatarToMascot("🥁", "kid")).toBe("random");
    expect(migrateLegacyAvatarToMascot("unknown-svg-id", "kid")).toBe("random");
    expect(migrateLegacyAvatarToMascot("filipe", "kid")).toBe("filipe");
  });
});

describe("30-second musical-time rolling live mascot mood", () => {
  it("recovers to rock after a bad opening once 30s of clean hits push old misses out of the window", () => {
    let state = initialRollingMood();
    let perfect = 0;
    let miss = 0;

    // Bad opening: 10 misses in the first 10 seconds -> 0% -> nervous
    for (let i = 1; i <= 10; i++) {
      miss += 1;
      const step = stepRollingMoodWindow(state, { songSec: i, perfect, good: 0, poor: 0, miss });
      state = step.state;
      if (i === 10) {
        expect(step.view.hasEnoughSamples).toBe(true);
        expect(step.view.meter).toBe(0);
        expect(step.view.expression).toBe("nervous");
      }
    }

    // Next 32 seconds (t = 12s..42s): 16 clean perfect hits (every 2s).
    // Even though cumulative accuracy is only 16/26 (~62%, "normal"), the last 30s (t = 12..42s)
    // contain ONLY the 16 perfect hits (100% -> "rock")!
    let lastView = null;
    for (let i = 1; i <= 16; i++) {
      perfect += 1;
      const step = stepRollingMoodWindow(state, {
        songSec: 10 + i * 2,
        perfect,
        good: 0,
        poor: 0,
        miss,
      });
      state = step.state;
      lastView = step.view;
    }

    expect(MOOD_WINDOW_SEC).toBe(30);
    expect(lastView?.windowCount).toBe(16);
    expect(lastView?.meter).toBe(100);
    expect(lastView?.expression).toBe("rock");
    // Final Summary mood remains based on overall accuracy (untouched by 30s window)
    expect(summaryMascotExpression(Math.round((100 * 16) / 26))).toBe("normal");
  });

  it("drops mood after 30s of strong playing followed by a cluster of recent misses", () => {
    let state = initialRollingMood();
    let perfect = 0;
    let miss = 0;

    // First 30 seconds: 15 perfect hits (t = 2..30s) -> rock
    for (let i = 1; i <= 15; i++) {
      perfect += 1;
      const step = stepRollingMoodWindow(state, { songSec: i * 2, perfect, good: 0, poor: 0, miss });
      state = step.state;
      if (i === 15) {
        expect(step.view.expression).toBe("rock");
      }
    }

    // Later section (t = 50..62s): 10 consecutive misses after old hits aged >30s past t=30s.
    // Cumulative accuracy is still 15/25 = 60% ("normal"), but last 30s (t = 32..62s) are 0% -> "nervous"!
    let lastView = null;
    for (let i = 1; i <= 10; i++) {
      miss += 1;
      const step = stepRollingMoodWindow(state, {
        songSec: 50 + i * 1.2,
        perfect,
        good: 0,
        poor: 0,
        miss,
      });
      state = step.state;
      lastView = step.view;
    }

    expect(lastView?.windowCount).toBe(10);
    expect(lastView?.meter).toBe(0);
    expect(lastView?.expression).toBe("nervous");
  });

  it("never expires the 30s window during a long pause because timestamps use musical song time, not Date.now()", () => {
    let state = initialRollingMood();
    let perfect = 0;

    // 10 perfect hits from songSec = 10..20s -> rock
    for (let i = 1; i <= 10; i++) {
      perfect += 1;
      state = stepRollingMoodWindow(state, { songSec: 10 + i, perfect, good: 0, poor: 0, miss: 0 }).state;
    }

    // Pause for 15 minutes of wall-clock time: songSec stays frozen at 20s, then resumes at 21s.
    const afterLongPause = stepRollingMoodWindow(state, {
      songSec: 21,
      perfect: perfect + 1,
      good: 0,
      poor: 0,
      miss: 0,
    });
    expect(afterLongPause.view.windowCount).toBe(11);
    expect(afterLongPause.view.meter).toBe(100);
    expect(afterLongPause.view.expression).toBe("rock");
  });

  it("holds neutral mood while fewer than 8 judged notes exist in the window at the start of a song, and clears on seek/restart", () => {
    expect(MOOD_MIN_JUDGED).toBe(8);
    let state = initialRollingMood();

    // 1 early miss, then up to 7 total misses -> still neutral ("normal" / 50)
    for (let i = 1; i <= 7; i++) {
      const step = stepRollingMoodWindow(state, {
        songSec: i,
        perfect: 0,
        good: 0,
        poor: 0,
        miss: i,
      });
      state = step.state;
      expect(step.view.hasEnoughSamples).toBe(false);
      expect(step.view.meter).toBe(METER_START);
      expect(step.view.expression).toBe("normal");
    }

    // 8th judged note crosses the guard -> immediately reflects real percentage (0% -> nervous)
    const eighth = stepRollingMoodWindow(state, {
      songSec: 8,
      perfect: 0,
      good: 0,
      poor: 0,
      miss: 8,
    });
    expect(eighth.view.hasEnoughSamples).toBe(true);
    expect(eighth.view.meter).toBe(0);
    expect(eighth.view.expression).toBe("nervous");

    // Seeking backwards resets the rolling buffer back to neutral
    const afterSeekBack = stepRollingMoodWindow(eighth.state, {
      songSec: 2,
      perfect: 0,
      good: 0,
      poor: 0,
      miss: 8,
    });
    expect(afterSeekBack.view.windowCount).toBe(0);
    expect(afterSeekBack.view.expression).toBe("normal");
  });
});
