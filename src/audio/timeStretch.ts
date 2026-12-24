/**
 * Overlap-add time stretch. Grains are copied at the original sample rate,
 * so pitch stays put while a rate below 1 makes the buffer longer.
 * Playback then uses AudioBufferSourceNode at rate 1.
 */

function hann(length: number): Float32Array {
  const window = new Float32Array(length);
  const denom = Math.max(1, length - 1);
  for (let i = 0; i < length; i++) {
    window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / denom);
  }
  return window;
}

export async function stretchChannel(input: Float32Array, rate: number): Promise<Float32Array> {
  if (!(rate > 0) || Math.abs(rate - 1) < 0.001 || input.length < 8) return new Float32Array(input);
  const frame = input.length >= 4096 ? 2048 : Math.max(64, Math.floor(input.length / 4));
  const hopOut = Math.max(1, Math.floor(frame / 4));
  const hopIn = Math.max(1, Math.round(hopOut * rate));
  const outLen = Math.max(frame, Math.floor(input.length / rate));
  const out = new Float32Array(outLen);
  const env = new Float32Array(outLen);
  const window = hann(frame);
  const search = Math.max(32, Math.floor(hopOut * 0.45));
  let inPos = 0;
  let outPos = 0;
  let hops = 0;
  while (outPos + frame <= outLen && inPos + frame <= input.length) {
    let place = inPos;
    if (hops > 0) {
      const probe = Math.min(frame - hopOut, 256);
      const from = Math.max(0, inPos - search);
      const to = Math.min(input.length - frame, inPos + search);
      let best = inPos;
      let bestScore = -Infinity;
      for (let cand = from; cand <= to; cand += 2) {
        let corr = 0;
        for (let i = 0; i < probe; i += 4) corr += out[outPos + i] * input[cand + i];
        const penalty = (Math.abs(cand - inPos) / search) * (Math.abs(corr) + 1e-6) * 0.2;
        const score = corr - penalty;
        if (score > bestScore) {
          bestScore = score;
          best = cand;
        }
      }
      place = best;
    }
    for (let i = 0; i < frame; i++) {
      const weight = window[i];
      out[outPos + i] += input[place + i] * weight;
      env[outPos + i] += weight;
    }
    inPos = place + hopIn;
    outPos += hopOut;
    hops += 1;
    if (hops % 400 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
  }
  for (let i = 0; i < outLen; i++) {
    if (env[i] > 1e-4) out[i] /= env[i];
  }
  return out;
}

export async function stretchBuffer(ctx: AudioContext, buffer: AudioBuffer, rate: number): Promise<AudioBuffer> {
  const channels: Float32Array[] = [];
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const copy = new Float32Array(buffer.getChannelData(channel));
    channels.push(await stretchChannel(copy, rate));
  }
  const length = channels[0]?.length ?? 1;
  const stretched = ctx.createBuffer(buffer.numberOfChannels, Math.max(1, length), buffer.sampleRate);
  for (let channel = 0; channel < channels.length; channel++) {
    const data = channels[channel];
    const target = stretched.getChannelData(channel);
    target.set(data.subarray(0, target.length));
  }
  return stretched;
}
