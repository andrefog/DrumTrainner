import { describe, expect, it } from "vitest";
import { AudioClock } from "./AudioClock";
import {
  AUDIO_LATENCY_MAX_MS,
  DEFAULT_BLUETOOTH_LATENCY_MS,
  DEFAULT_WIRED_LATENCY_MS,
  buildCalibrationClickTimes,
  calibrationVisualPulseAt,
  formatOutputProfileBadge,
  matchCalibrationTapDeltaMs,
  readBrowserReportedLatency,
  summarizeCalibrationSamples,
} from "./outputLatency";
import { WaitModeEngine } from "../engine/waitMode";
import type { WaitPassage } from "../engine/waitPassage";
import { MemoryStorage } from "../learn/storage";
import { GlobalSettingsStore, parseGlobalSettings } from "../prefs/globalSettings";

describe("dual audio output profiles (wired P2 vs Bluetooth)", () => {
  it("persists wired and Bluetooth latencies and pad-mute preferences independently", () => {
    const storage = new MemoryStorage();
    const store = new GlobalSettingsStore(storage);

    // Defaults: wired 0 ms, pad sound enabled
    expect(store.get().audio.outputProfile).toBe("wired");
    expect(store.get().audio.latencyMs).toBe(DEFAULT_WIRED_LATENCY_MS);
    expect(store.get().audio.muteInternalPads).toBe(false);
    expect(formatOutputProfileBadge("wired", 0)).toBe("P2 0 ms");

    // Switch to Bluetooth -> automatically applies memorized Bluetooth latency and mutes internal pads
    store.patchAudio({ outputProfile: "bluetooth" });
    expect(store.get().audio.outputProfile).toBe("bluetooth");
    expect(store.get().audio.latencyMs).toBe(DEFAULT_BLUETOOTH_LATENCY_MS);
    expect(store.get().audio.muteInternalPads).toBe(true);
    expect(formatOutputProfileBadge("bluetooth", 446)).toBe("BT ~446 ms");

    // Calibrate Bluetooth to 462 ms
    store.patchAudio({ latencyMs: 462 });
    expect(store.get().audio.latencyMs).toBe(462);
    expect(store.get().audio.outputLatencyByProfile.bluetooth).toBe(462);
    expect(store.get().audio.outputLatencyByProfile.wired).toBe(0);

    // Switch back to wired -> restores 0 ms and pad sound ON
    store.patchAudio({ outputProfile: "wired" });
    expect(store.get().audio.latencyMs).toBe(0);
    expect(store.get().audio.muteInternalPads).toBe(false);

    // Adjust wired to 12 ms and reload from storage -> both profiles remembered independently
    store.patchAudio({ latencyMs: 12 });
    const reloaded = new GlobalSettingsStore(storage);
    expect(reloaded.get().audio.outputLatencyByProfile).toEqual({ wired: 12, bluetooth: 462 });
    expect(reloaded.get().audio.muteInternalPadsByProfile).toEqual({ wired: false, bluetooth: true });
    expect(reloaded.get().audio.latencyMs).toBe(12);

    reloaded.patchAudio({ outputProfile: "bluetooth" });
    expect(reloaded.get().audio.latencyMs).toBe(462);
    expect(reloaded.get().audio.muteInternalPads).toBe(true);
  });

  it("migrates legacy latencyMs cleanly into wired profile and clamps to -300..1000 ms", () => {
    const legacy = parseGlobalSettings({ audio: { latencyMs: -25 } });
    expect(legacy.audio.outputProfile).toBe("wired");
    expect(legacy.audio.latencyMs).toBe(-25);
    expect(legacy.audio.outputLatencyByProfile.wired).toBe(-25);
    expect(legacy.audio.outputLatencyByProfile.bluetooth).toBe(DEFAULT_BLUETOOTH_LATENCY_MS);

    const clamped = parseGlobalSettings({ audio: { outputProfile: "bluetooth", latencyMs: 1800 } });
    expect(clamped.audio.latencyMs).toBe(AUDIO_LATENCY_MAX_MS);
  });

  it("reads browser-reported outputLatency + baseLatency safely when exposed", () => {
    expect(readBrowserReportedLatency(null).supported).toBe(false);
    const fakeCtx = { outputLatency: 0.012, baseLatency: 0.005 } as unknown as AudioContext;
    expect(readBrowserReportedLatency(fakeCtx)).toEqual({
      supported: true,
      outputMs: 12,
      baseMs: 5,
      totalMs: 17,
    });
  });
});

describe("8-click latency calibrator math", () => {
  it("matches Bluetooth taps ~446 ms after clicks, discards outliers, and averages clean samples", () => {
    const clicks = buildCalibrationClickTimes(10.0, 100, 8);
    expect(clicks).toHaveLength(8);
    expect(clicks[1] - clicks[0]).toBeCloseTo(0.6, 5);

    // 7 steady hits around 446 ms + 1 wild outlier at 710 ms
    const tapOffsetsMs = [442, 448, 450, 710, 444, 446, 449, 443];
    const measured: number[] = [];
    for (let i = 0; i < clicks.length; i++) {
      const m = matchCalibrationTapDeltaMs(clicks[i] + tapOffsetsMs[i] / 1000, clicks, 446);
      expect(m?.clickIndex).toBe(i);
      if (m) measured.push(m.deltaMs);
    }

    const result = summarizeCalibrationSamples(measured);
    expect(result.discardedSamplesMs).toEqual([710]);
    expect(result.keptSamplesMs).toHaveLength(7);
    expect(result.suggestedMs).toBe(446);
    expect(result.spreadMs).toBeLessThanOrEqual(5);

    // Visual pulse peaks at compensatedNow == clickTime
    const atClick = calibrationVisualPulseAt(clicks[2], clicks);
    expect(atClick.activeClickIndex).toBe(2);
    expect(atClick.intensity).toBeCloseTo(1, 3);
  });
});

describe("AudioClock negative preroll & Bluetooth synchronization", () => {
  it("lets effectiveBeat start negative during initial Bluetooth latency while keeping audio currentBeat unshifted", () => {
    const clock = new AudioClock();
    clock.bpm = 120; // 2 beats/sec
    clock.setLatency(446);
    clock.playing = true;
    clock.paused = false;
    clock.pausedBeats = 0;
    clock.origin = 10.0;

    let fakeAcNow = 10.0;
    clock.now = () => fakeAcNow;

    // Right when audio starts at 10.0s, effective visual/judgment time is 9.554s (-0.446s -> -0.892 beats)
    expect(clock.currentBeat()).toBeCloseTo(0, 5);
    expect(clock.effectiveNow()).toBeCloseTo(9.554, 4);
    expect(clock.effectiveBeat()).toBeCloseTo(-0.892, 3);

    // 446 ms later (when beat 0 reaches the drummer's Bluetooth ears), effectiveBeat lands cleanly on 0.0
    fakeAcNow = 10.446;
    expect(clock.currentBeat()).toBeCloseTo(0.892, 3);
    expect(clock.effectiveBeat()).toBeCloseTo(0, 4);
  });
});

describe("WaitModeEngine output latency compensation", () => {
  it("schedules count-in and metronome clicks ahead by outputLatencySec without clipping click 1", () => {
    const passage: WaitPassage = {
      title: "Teste BT",
      bpm: 120,
      beatsPerBar: 4,
      barCount: 1,
      sourceStartBar: 0,
      notes: [
        { bar: 0, beatInBar: 0, absBeat: 0, piece: "kick", vel: 100 },
        { bar: 0, beatInBar: 1, absBeat: 1, piece: "snare", vel: 100 },
      ],
    };

    const wait = new WaitModeEngine(passage, {
      bpm: 120,
      metronome: true,
      startMode: "count-in",
      countInStyle: "simple",
      initialBriefing: false,
    });

    const latencySec = 0.446;
    const tAudio = 5.0;
    // Start using compensated visual clock (tAudio - latencySec) and pass latencySec for audio lead
    wait.play(tAudio - latencySec, latencySec);
    // Count-in starts behind -4 by latencySec * 2 beats/sec so click 1 is scheduled right at tAudio
    expect(wait.continuousBeat).toBeLessThan(-4);
    const clicks = wait.collectMetronomeClicks(tAudio, 0.12, latencySec);
    expect(clicks.length).toBeGreaterThanOrEqual(1);
    expect(clicks[0].whenSec).toBeGreaterThanOrEqual(tAudio - 1e-4);
    expect(clicks[0].whenSec).toBeCloseTo(tAudio, 3);
  });
});
