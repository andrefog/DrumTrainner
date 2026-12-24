import { describe, expect, it } from "vitest";
import { AudioClock } from "./AudioClock";
import { StemMixer } from "./StemMixer";
import { sumStereoStems } from "./stretchPlayer";

function fakeBuffer(channels: Float32Array[], sampleRate = 48000): AudioBuffer {
  return {
    sampleRate,
    length: channels[0]?.length ?? 0,
    duration: (channels[0]?.length ?? 0) / sampleRate,
    numberOfChannels: channels.length,
    getChannelData: (idx: number) => channels[idx],
  } as unknown as AudioBuffer;
}

describe("sumStereoStems", () => {
  it("sums stereo and mono stems weighted by gain and skips muted stems", () => {
    const bass = fakeBuffer([new Float32Array([0.4, -0.2, 0.1])]); // mono
    const other = fakeBuffer([new Float32Array([0.2, 0.3]), new Float32Array([-0.1, 0.5])]); // stereo
    const muted = fakeBuffer([new Float32Array([0.9, 0.9, 0.9])]);

    const mix = sumStereoStems([
      { buffer: bass, gain: 0.5 },
      { buffer: other, gain: 1 },
      { buffer: muted, gain: 0 },
    ]);

    expect(mix).not.toBeNull();
    expect(mix!.left.length).toBe(3);
    expect(mix!.left[0]).toBeCloseTo(0.4, 5);
    expect(mix!.right[0]).toBeCloseTo(0.1, 5);
    expect(mix!.left[1]).toBeCloseTo(0.2, 5);
    expect(mix!.right[1]).toBeCloseTo(0.4, 5);
    expect(mix!.left[2]).toBeCloseTo(0.05, 5);
    expect(mix!.right[2]).toBeCloseTo(0.05, 5);
  });

  it("soft-clamps peaks above 0.96 so summed stems never clip inside the stretcher", () => {
    const a = fakeBuffer([new Float32Array([0.8, -0.7]), new Float32Array([0.8, -0.7])]);
    const b = fakeBuffer([new Float32Array([0.8, -0.7]), new Float32Array([0.8, -0.7])]);

    const mix = sumStereoStems([
      { buffer: a, gain: 1 },
      { buffer: b, gain: 1 },
    ]);

    expect(mix).not.toBeNull();
    expect(mix!.left[0]).toBeCloseTo(0.96, 5);
    expect(mix!.right[0]).toBeCloseTo(0.96, 5);
    expect(Math.abs(mix!.left[1])).toBeLessThan(0.96);
  });

  it("returns null when no stems are audible", () => {
    const muted = fakeBuffer([new Float32Array([0.5, 0.5])]);
    expect(sumStereoStems([{ buffer: muted, gain: 0 }])).toBeNull();
    expect(sumStereoStems([])).toBeNull();
  });

  it("resamples 44.1 kHz stems (Demucs) to 48 kHz AudioContext sampleRate so timing never drifts", () => {
    const srIn = 44100;
    const srOut = 48000;
    const samplesIn = new Float32Array(srIn * 2); // 2.0 seconds at 44.1 kHz
    // Put a sharp spike at exactly t = 1.000s (sample 44100)
    samplesIn[srIn] = 0.8;
    const stem = fakeBuffer([samplesIn, samplesIn], srIn);

    const mix = sumStereoStems([{ buffer: stem, gain: 1 }], srOut);
    expect(mix).not.toBeNull();
    expect(mix!.sampleRate).toBe(srOut);
    expect(mix!.left.length).toBe(srOut * 2);
    expect(mix!.duration).toBeCloseTo(2.0, 4);

    // Peak must land at t = 1.000s in 48 kHz space (sample 48000)
    let peakIdx = 0;
    for (let i = 0; i < mix!.left.length; i++) {
      if (mix!.left[i] > mix!.left[peakIdx]) peakIdx = i;
    }
    expect(peakIdx / srOut).toBeCloseTo(1.0, 3);
  });
});

describe("StemMixer live rate transition", () => {
  it("stops native 1x sources and does not recurse when transitioning to altered speed", () => {
    let stopped = 0;
    let startedRates: number[] = [];
    const gainParam = () => ({ value: 1, cancelScheduledValues: () => {}, setValueAtTime: () => {} });
    const fakeCtx = {
      state: "running",
      currentTime: 2,
      destination: {},
      createGain: () => ({ gain: gainParam(), connect: () => {} }),
      createDynamicsCompressor: () => ({
        threshold: { value: 0 },
        knee: { value: 0 },
        ratio: { value: 1 },
        attack: { value: 0 },
        release: { value: 0 },
        connect: () => {},
      }),
      createBufferSource: () => {
        const node = {
          buffer: null as AudioBuffer | null,
          playbackRate: { value: 1 },
          connect: () => {},
          disconnect: () => {},
          start: () => {
            startedRates.push(node.playbackRate.value);
          },
          stop: () => {
            stopped += 1;
          },
        };
        return node;
      },
    } as unknown as AudioContext;

    const clock = new AudioClock();
    clock.ctx = fakeCtx;
    clock.bpm = 120;
    clock.playing = true;
    clock.paused = false;
    clock.origin = 1;

    const mixer = new StemMixer(clock);
    const backing = fakeBuffer([new Float32Array(48000 * 10), new Float32Array(48000 * 10)], 48000);
    mixer.loadUserBacking(backing, "song.mp3");
    expect(startedRates).toEqual([1]);

    clock.setPlaybackRate(0.75);
    mixer.syncLiveRate();
    expect(stopped).toBeGreaterThanOrEqual(1);
    expect(startedRates[startedRates.length - 1]).toBe(0.75);
  });
});
