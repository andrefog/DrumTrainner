import { describe, expect, it } from "vitest";
import { stretchChannel } from "./timeStretch";

function sine(freq: number, seconds: number, sampleRate: number): Float32Array {
  const length = Math.floor(seconds * sampleRate);
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) out[i] = Math.sin((2 * Math.PI * freq * i) / sampleRate);
  return out;
}

function dominantLag(samples: Float32Array, minLag: number, maxLag: number): number {
  let best = minLag;
  let bestCorr = -Infinity;
  const start = Math.floor(samples.length * 0.25);
  const length = Math.min(3000, samples.length - maxLag - start);
  for (let lag = minLag; lag <= maxLag; lag++) {
    let corr = 0;
    for (let i = 0; i < length; i += 2) corr += samples[start + i] * samples[start + i + lag];
    if (corr > bestCorr) {
      bestCorr = corr;
      best = lag;
    }
  }
  return best;
}

describe("pitch-preserving time stretch", () => {
  it("returns the original samples at full speed", async () => {
    const input = sine(220, 0.4, 22050);
    const same = await stretchChannel(input, 1);
    expect(same.length).toBe(input.length);
    expect(same[100]).toBeCloseTo(input[100], 5);
    expect(same[1000]).toBeCloseTo(input[1000], 5);
  });

  it("doubles the length at 50% and keeps the original period", async () => {
    const sampleRate = 22050;
    const input = sine(220, 0.7, sampleRate);
    const period = dominantLag(input, 80, 120);
    expect(period).toBeGreaterThan(98);
    expect(period).toBeLessThan(104);

    const output = await stretchChannel(input, 0.5);
    expect(output.length).toBe(Math.floor(input.length / 0.5));
    const stretchedPeriod = dominantLag(output, 80, 120);
    expect(Math.abs(stretchedPeriod - period)).toBeLessThanOrEqual(2);

    let energy = 0;
    for (let i = 2000; i < 5000; i++) energy += output[i] * output[i];
    expect(energy).toBeGreaterThan(20);
  });
});
