/** Pure audio helpers for browser Demucs. The model expects 44.1 kHz stereo. */

export const DEMUCS_SAMPLE_RATE = 44100;
/** One HTDemucs window. Shorter clips are padded so the segment count stays valid. */
export const DEMUCS_WINDOW = 343980;

export type Stereo = {
  left: Float32Array;
  right: Float32Array;
};

export function channelsToStereo(channels: Float32Array[]): Stereo {
  if (channels.length === 0) {
    return { left: new Float32Array(), right: new Float32Array() };
  }
  const left = channels[0];
  const right = channels.length > 1 ? channels[1] : left.slice();
  return { left, right: right.length === left.length ? right : fitLength(right, left.length) };
}

export function resampleLinear(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (!(fromRate > 0) || !(toRate > 0)) throw new Error("Taxa de amostragem inválida");
  if (input.length === 0 || fromRate === toRate) return input.slice();
  const outLength = Math.max(1, Math.round((input.length * toRate) / fromRate));
  const out = new Float32Array(outLength);
  const scale = fromRate / toRate;
  for (let i = 0; i < outLength; i++) {
    const position = i * scale;
    const index = Math.floor(position);
    const frac = position - index;
    const a = input[Math.min(index, input.length - 1)] ?? 0;
    const b = input[Math.min(index + 1, input.length - 1)] ?? a;
    out[i] = a + (b - a) * frac;
  }
  return out;
}

export function resampleStereo(stereo: Stereo, fromRate: number, toRate: number): Stereo {
  return {
    left: resampleLinear(stereo.left, fromRate, toRate),
    right: resampleLinear(stereo.right, fromRate, toRate),
  };
}

/** Sum stems. HTDemucs reconstructs the mix as drums + bass + other + vocals. */
export function mixStereo(tracks: Stereo[]): Stereo {
  const length = tracks.reduce((max, track) => Math.max(max, track.left.length, track.right.length), 0);
  const left = new Float32Array(length);
  const right = new Float32Array(length);
  for (const track of tracks) {
    const n = Math.min(length, track.left.length, track.right.length);
    for (let i = 0; i < n; i++) {
      left[i] += track.left[i];
      right[i] += track.right[i];
    }
  }
  return { left, right };
}

export function padStereo(stereo: Stereo, minLength: number): { stereo: Stereo; length: number } {
  const length = Math.min(stereo.left.length, stereo.right.length);
  if (length >= minLength) {
    return {
      stereo: { left: stereo.left.subarray(0, length), right: stereo.right.subarray(0, length) },
      length,
    };
  }
  const left = new Float32Array(minLength);
  const right = new Float32Array(minLength);
  left.set(stereo.left.subarray(0, length));
  right.set(stereo.right.subarray(0, length));
  return { stereo: { left, right }, length };
}

export function trimStereo(stereo: Stereo, length: number): Stereo {
  return {
    left: stereo.left.slice(0, length),
    right: stereo.right.slice(0, length),
  };
}

export function stereoBytes(stereo: Stereo): number {
  return stereo.left.byteLength + stereo.right.byteLength;
}

function fitLength(input: Float32Array, length: number): Float32Array {
  const out = new Float32Array(length);
  out.set(input.subarray(0, length));
  return out;
}
