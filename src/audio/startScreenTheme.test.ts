import { describe, expect, it } from "vitest";
import {
  START_THEME_AUDIO_PATH,
  StartScreenAudioPlayer,
  VISUALIZER_BAR_COUNT,
  computeVisualizerBarLevels,
  resolvePublicAssetUrl,
} from "./startScreenTheme";

describe("StartScreenAudioPlayer & reactive EQ visualizer", () => {
  it("resolves public audio paths cleanly without duplicate slashes", () => {
    expect(resolvePublicAssetUrl(START_THEME_AUDIO_PATH)).toBe("/audio/theme-start.mp3");
    expect(resolvePublicAssetUrl("/audio/sunrise-drumless.mp3")).toBe("/audio/sunrise-drumless.mp3");
  });

  it("handles missing Audio/AudioContext gracefully in non-browser environments", async () => {
    const player = new StartScreenAudioPlayer("/audio/theme-start.mp3");
    const states: boolean[] = [];
    const unsub = player.subscribe((snap) => states.push(snap.isPlaying));

    expect(player.snapshot().isPlaying).toBe(false);
    expect(player.readFrequencyData()).toBeNull();

    player.setVolume(0.8, 0.5);
    expect(player.snapshot().mutedByVolume).toBe(false);
    player.setVolume(0, 0.8);
    expect(player.snapshot().mutedByVolume).toBe(true);

    // Must not throw when Audio / AudioContext are absent
    await expect(player.tryAutoplay()).resolves.toBe(false);
    await expect(player.toggle()).resolves.toBe(false);
    player.pause();
    player.fadeOutAndStop(300);
    unsub();
    player.dispose();
    expect(states[0]).toBe(false);
  });

  it("reacts strongly to frequency bins while playing and settles into a gentle idle wave when paused", () => {
    const count = VISUALIZER_BAR_COUNT;
    const prev = new Float32Array(count).fill(0.15);
    const out = new Float32Array(count);

    // Simulate strong kick (low bins), snare (mid bins), and cymbal (high bins)
    const freq = new Uint8Array(128).fill(210);
    computeVisualizerBarLevels({
      isPlaying: true,
      frequencyData: freq,
      barCount: count,
      prevLevels: prev,
      outLevels: out,
      nowSec: 1.0,
      dtSec: 0.032,
    });
    const playingAvg = out.reduce((sum, v) => sum + v, 0) / count;
    expect(playingAvg).toBeGreaterThan(0.45);
    expect(out.every((v) => v >= 0.08 && v <= 1)).toBe(true);

    // Copy active levels into prev, then run several paused frames -> smoothly decays toward calm idle wave
    prev.set(out);
    for (let step = 0; step < 30; step++) {
      computeVisualizerBarLevels({
        isPlaying: false,
        frequencyData: null,
        barCount: count,
        prevLevels: prev,
        outLevels: out,
        nowSec: 2.0 + step * 0.05,
        dtSec: 0.05,
      });
      prev.set(out);
    }
    const pausedAvg = out.reduce((sum, v) => sum + v, 0) / count;
    expect(pausedAvg).toBeLessThan(0.32);
    expect(pausedAvg).toBeGreaterThan(0.1);
    expect(out.every((v) => v >= 0.08 && v <= 0.35)).toBe(true);
  });
});
