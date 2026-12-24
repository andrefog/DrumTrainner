import { describe, expect, it } from "vitest";
import {
  FRUSTRATED_MS,
  METER_MAX,
  METER_MIN,
  METER_START,
  MISS_COOLDOWN_MS,
  PLAY_MASCOTS,
  initialMeter,
  meterExpression,
  meterZone,
  migrateLegacyAvatarToMascot,
  pickPlayMascot,
  resolveMascotForSession,
  stepMeter,
  stepMood,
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
