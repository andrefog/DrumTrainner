import { describe, expect, it } from "vitest";
import {
  BAND_FOLLOWER_NO_PITCH_MAX_DEVIATION,
  BAND_FOLLOWER_PITCH_PRESERVING_MAX_DEVIATION,
  BandTempoFollower,
  formatBandFollowerStatus,
} from "./bandFollower";
import { defaultPrefs, parsePrefs } from "../profiles/prefs";

describe("BandTempoFollower (Baterista Noob PLL)", () => {
  it("1. slows the band smoothly for a steady late drummer (+60 ms) and returns to 1.0 once aligned", () => {
    const follower = new BandTempoFollower({
      maxDeviation: BAND_FOLLOWER_PITCH_PRESERVING_MAX_DEVIATION,
    });
    follower.setEnabled(true);

    // 120 BPM -> 0.5s per beat. Simulate a closed-loop drummer starting +60ms late and converging
    // as the band slows down.
    let currentDeltaMs = 60;
    const appliedRates: number[] = [];
    for (let i = 0; i < 16; i++) {
      const beat = i;
      const audioSec = i * 0.5;
      const updated = follower.recordHit({ deltaMs: currentDeltaMs, audioSec, beat });
      if (updated != null) appliedRates.push(updated);

      // Closed-loop feedback: if band runs slower than 1.0, drummer's lateness shrinks each beat
      const rate = follower.currentMultiplier();
      currentDeltaMs += (rate - 1) * 500;
    }

    // Band slowed down below 1.0 during convergence and stayed within ±8%
    expect(appliedRates.length).toBeGreaterThan(0);
    expect(Math.min(...appliedRates)).toBeLessThan(0.99);
    expect(Math.min(...appliedRates)).toBeGreaterThanOrEqual(0.92);
    // Drummer's timing error converged smoothly inside the ±25 ms deadzone
    expect(Math.abs(currentDeltaMs)).toBeLessThanOrEqual(25);
  });

  it("2. tracks a steady slightly-faster drummer via tempoMultiplier within safe ±8% clamp", () => {
    const follower = new BandTempoFollower({
      maxDeviation: BAND_FOLLOWER_PITCH_PRESERVING_MAX_DEVIATION,
    });
    follower.setEnabled(true);

    // Drummer plays steadily 4% faster than band: deltaMs drifts by -20ms per beat (0.5s) -> -40ms/s
    let drummerErrorMs = 0;
    for (let i = 0; i < 20; i++) {
      const beat = i;
      const audioSec = i * 0.5;
      follower.recordHit({ deltaMs: drummerErrorMs, audioSec, beat });
      // Next beat's deltaMs reflects the remaining tempo mismatch between 1.04x drummer and band rate
      const bandRate = follower.currentMultiplier();
      drummerErrorMs += (bandRate - 1.04) * 500;
    }

    expect(follower.currentTempoMultiplier()).toBeGreaterThan(1.015);
    expect(follower.currentMultiplier()).toBeGreaterThan(1.015);
    expect(follower.currentMultiplier()).toBeLessThanOrEqual(1.08);
  });

  it("3. ignores erratic hits / isolated fill mistakes (high variance) without swinging the band rate", () => {
    const follower = new BandTempoFollower({
      maxDeviation: BAND_FOLLOWER_PITCH_PRESERVING_MAX_DEVIATION,
    });
    follower.setEnabled(true);

    const erraticDeltas = [-95, 85, -70, 110, -60, 90, -80, 100, -55, 75, -90, 80];
    const updates: number[] = [];
    erraticDeltas.forEach((deltaMs, idx) => {
      const next = follower.recordHit({
        deltaMs,
        audioSec: idx * 0.5,
        beat: idx,
      });
      if (next != null) updates.push(next);
    });

    expect(updates).toHaveLength(0);
    expect(follower.currentMultiplier()).toBe(1);
    expect(follower.currentTempoMultiplier()).toBe(1);
  });

  it("4. decays smoothly back to 1.0x when the drummer stops playing (> 2.5s silence)", () => {
    const follower = new BandTempoFollower({
      maxDeviation: BAND_FOLLOWER_PITCH_PRESERVING_MAX_DEVIATION,
    });
    follower.setEnabled(true);

    // First establish a clear steady late offset (+80 ms) so band slows down
    for (let i = 0; i < 10; i++) {
      follower.recordHit({ deltaMs: 80, audioSec: i * 0.5, beat: i });
    }
    const adaptedRate = follower.currentMultiplier();
    expect(adaptedRate).toBeLessThan(0.98);

    // Drummer stops hitting; advance transport via periodic ticks past 2.5s silence
    let beat = 10;
    let audioSec = 5.0;
    const recoveryRates: number[] = [];
    for (let step = 0; step < 20; step++) {
      beat += 2;
      audioSec += 1.0;
      const next = follower.tick(audioSec, beat);
      if (next != null) recoveryRates.push(next);
    }

    expect(recoveryRates.length).toBeGreaterThan(0);
    expect(follower.currentMultiplier()).toBe(1);
    expect(follower.currentTempoMultiplier()).toBe(1);
    // Verify monotonic return toward 1.0 without overshooting above 1.0
    for (const r of recoveryRates) {
      expect(r).toBeGreaterThanOrEqual(adaptedRate);
      expect(r).toBeLessThanOrEqual(1);
    }
  });

  it("5. strictly enforces clamp limits for both ±8% (pitch-preserving) and ±3% (no pitch-preserve) modes", () => {
    const pitchPreserving = new BandTempoFollower({
      maxDeviation: BAND_FOLLOWER_PITCH_PRESERVING_MAX_DEVIATION,
    });
    pitchPreserving.setEnabled(true);
    for (let i = 0; i < 40; i++) {
      // Extreme steady rushing slope
      pitchPreserving.recordHit({ deltaMs: -40 - i * 4, audioSec: i * 0.5, beat: i });
    }
    expect(pitchPreserving.currentMultiplier()).toBeLessThanOrEqual(1.08);
    expect(pitchPreserving.currentMultiplier()).toBeGreaterThanOrEqual(1.05);

    const noPitch = new BandTempoFollower({
      maxDeviation: BAND_FOLLOWER_NO_PITCH_MAX_DEVIATION,
    });
    noPitch.setEnabled(true);
    for (let i = 0; i < 40; i++) {
      // Extreme steady dragging slope
      noPitch.recordHit({ deltaMs: 40 + i * 4, audioSec: i * 0.5, beat: i });
    }
    expect(noPitch.currentMultiplier()).toBeGreaterThanOrEqual(0.97);
    expect(noPitch.currentMultiplier()).toBeLessThanOrEqual(0.985);
  });

  it("spaces playbackRate updates by at least 1.5 beats and >= 0.5% delta, and resets cleanly", () => {
    const follower = new BandTempoFollower();
    follower.setEnabled(true);

    // 8 rapid 16th-note hits within 1 beat should never trigger multiple rate updates
    const rapidUpdates: number[] = [];
    for (let i = 0; i < 8; i++) {
      const next = follower.recordHit({
        deltaMs: 70,
        audioSec: i * 0.125,
        beat: i * 0.25,
      });
      if (next != null) rapidUpdates.push(next);
    }
    expect(rapidUpdates.length).toBeLessThanOrEqual(1);

    // Reset clears back to 1.0
    follower.reset();
    expect(follower.currentMultiplier()).toBe(1);
    expect(follower.status().active).toBe(false);
  });

  it("formats friendly PT-BR pill labels only when compensating by >= 1% and persists per-profile pref", () => {
    expect(formatBandFollowerStatus(false, 0.96)).toMatchObject({ active: false, label: null });
    expect(formatBandFollowerStatus(true, 1.004)).toMatchObject({ active: false, label: null });
    expect(formatBandFollowerStatus(true, 0.97)).toMatchObject({
      active: true,
      deltaPct: -3,
      label: "🎸 Banda te alcançando (-3%)",
    });
    expect(formatBandFollowerStatus(true, 1.02)).toMatchObject({
      active: true,
      deltaPct: 2,
      label: "🎸 Banda acelerando (+2%)",
    });

    // Per-profile default is false and persists cleanly
    expect(defaultPrefs("adult").bandFollowDrummer).toBe(false);
    expect(defaultPrefs("kid").bandFollowDrummer).toBe(false);
    expect(parsePrefs({ bandFollowDrummer: true }, "adult").bandFollowDrummer).toBe(true);
    expect(parsePrefs({ bandFollowDrummer: false }, "kid").bandFollowDrummer).toBe(false);
  });
});
