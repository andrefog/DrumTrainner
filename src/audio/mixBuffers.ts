import type { Stereo } from "../separate/audio";

/** First two minutes are enough to align a chart, including a long intro. */
export const ANALYSIS_SECONDS = 120;

export function sumMono(buffers: AudioBuffer[]): { samples: Float32Array; sampleRate: number } {
  const sampleRate = buffers[0].sampleRate;
  const length = Math.min(
    ...buffers.map((buffer) => Math.min(buffer.length, Math.max(1, Math.floor(ANALYSIS_SECONDS * buffer.sampleRate)))),
  );
  const out = new Float32Array(length);
  const scale = 1 / buffers.length;
  for (const buffer of buffers) {
    const channels = buffer.numberOfChannels;
    const perChannel = scale / channels;
    for (let channel = 0; channel < channels; channel++) {
      const data = buffer.getChannelData(channel);
      for (let i = 0; i < length; i++) out[i] += data[i] * perChannel;
    }
  }
  return { samples: out, sampleRate };
}

export function monoPrefix(buffer: AudioBuffer): { samples: Float32Array; sampleRate: number } {
  const length = Math.min(buffer.length, Math.max(1, Math.floor(ANALYSIS_SECONDS * buffer.sampleRate)));
  const out = new Float32Array(length);
  const channels = buffer.numberOfChannels;
  const scale = 1 / channels;
  for (let channel = 0; channel < channels; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i++) out[i] += data[i] * scale;
  }
  return { samples: out, sampleRate: buffer.sampleRate };
}

export function stereoToBuffer(ctx: AudioContext, stereo: Stereo, sampleRate: number): AudioBuffer {
  const length = Math.min(stereo.left.length, stereo.right.length);
  const buffer = ctx.createBuffer(2, Math.max(1, length), sampleRate);
  if (length === 0) return buffer;
  const left = new Float32Array(length);
  const right = new Float32Array(length);
  left.set(stereo.left.subarray(0, length));
  right.set(stereo.right.subarray(0, length));
  buffer.copyToChannel(left, 0);
  buffer.copyToChannel(right, 1);
  return buffer;
}
