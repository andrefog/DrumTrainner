import { describe, expect, it } from "vitest";
import {
  channelsToStereo,
  mixStereo,
  padStereo,
  resampleLinear,
  stereoBytes,
  trimStereo,
} from "./audio";
import { sha256Hex, stemCacheKey } from "./hash";
import { etaMs, formatBytes, formatEta } from "./progress";
import { playbackSkipReason } from "../audio/StemMixer";
import { separationSupport } from "./support";

describe("resample and mix", () => {
  it("upsamples a ramp to twice the rate", () => {
    const input = new Float32Array([0, 1, 0]);
    const out = resampleLinear(input, 22050, 44100);
    expect(out.length).toBe(6);
    expect(out[0]).toBeCloseTo(0, 5);
    expect(out[2]).toBeCloseTo(1, 5);
    expect(out[4]).toBeCloseTo(0, 5);
  });

  it("copies when the sample rate already matches", () => {
    const input = new Float32Array([0.25, -0.5]);
    const out = resampleLinear(input, 44100, 44100);
    expect(out).toEqual(input);
    expect(out).not.toBe(input);
  });

  it("sums bass, other and vocals into no_drums", () => {
    const bass = { left: new Float32Array([0.2, 0]), right: new Float32Array([0, 0.2]) };
    const other = { left: new Float32Array([0.3, 0.1]), right: new Float32Array([0.1, 0]) };
    const vocals = { left: new Float32Array([0, 0.4]), right: new Float32Array([0.4, 0]) };
    const mix = mixStereo([bass, other, vocals]);
    expect(mix.left[0]).toBeCloseTo(0.5, 5);
    expect(mix.left[1]).toBeCloseTo(0.5, 5);
    expect(mix.right[0]).toBeCloseTo(0.5, 5);
    expect(mix.right[1]).toBeCloseTo(0.2, 5);
  });

  it("pads short clips to the Demucs window and trims back", () => {
    const stereo = channelsToStereo([new Float32Array([1, 2, 3])]);
    const padded = padStereo(stereo, 8);
    expect(padded.length).toBe(3);
    expect(padded.stereo.left.length).toBe(8);
    expect(padded.stereo.left[0]).toBe(1);
    expect(padded.stereo.left[7]).toBe(0);
    expect(Array.from(trimStereo(padded.stereo, padded.length).right)).toEqual([1, 2, 3]);
  });

  it("counts stem bytes", () => {
    const stereo = { left: new Float32Array(4), right: new Float32Array(4) };
    expect(stereoBytes(stereo)).toBe(32);
  });
});

describe("cache key and progress", () => {
  it("hashes audio bytes and namespaces the stem cache", async () => {
    const hash = await sha256Hex(new TextEncoder().encode("abc"));
    expect(hash).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(stemCacheKey(hash)).toBe(`stems:${hash}`);
  });

  it("estimates remaining time only after a little progress", () => {
    expect(etaMs(1000, 0)).toBeNull();
    expect(etaMs(10_000, 0.25)).toBeCloseTo(30_000, 5);
    expect(formatEta(90_000)).toBe("~1 min 30 s");
    expect(formatEta(null)).toBe("");
    expect(formatBytes(180_000_000)).toBe("171.7 MB");
  });

  it("flags a playhead that has already run past the audio", () => {
    expect(playbackSkipReason(0, [20])).toBeNull();
    expect(playbackSkipReason(19.5, [20])).toBeNull();
    expect(playbackSkipReason(21, [20, 8])).toBe("past-end");
  });

  it("explains missing WebAssembly and the CPU fallback", () => {
    expect(separationSupport({ wasm: false, isolated: true, gpu: true }).ok).toBe(false);
    expect(separationSupport({ wasm: true, isolated: true, gpu: false }).note).toMatch(/WASM/);
    expect(separationSupport({ wasm: true, isolated: false, gpu: false }).note).toMatch(/COOP/);
  });
});
