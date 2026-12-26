/**
 * Lightweight native Web Audio Master Bus FX chain for acoustic drum samples:
 * `Voice Gain -> Master Bus -> DynamicsCompressorNode -> destination`
 * with a parallel short stereo Room Reverb (`ConvolverNode`) built from a
 * procedural filtered exponential-decay impulse response (~0.45 s).
 */

export const DEFAULT_ROOM_AMBIENCE = 0.12;
export const ROOM_REVERB_DURATION_SEC = 0.45;
const ROOM_DECAY_TAU_SEC = 0.11;
const ROOM_PREDELAY_SEC = 0.005;
const ROOM_LP_HZ = 4200;
const ROOM_HP_HZ = 180;

/**
 * Generate a lightweight stereo room impulse response (~0.45 s) in code
 * with early reflections, filtered exponential decay, and clean tail fade-out.
 */
export function generateRoomImpulseResponse(
  ctx: Pick<AudioContext, "createBuffer" | "sampleRate">,
  durationSec = ROOM_REVERB_DURATION_SEC,
): AudioBuffer {
  const sampleRate = Math.max(8000, ctx.sampleRate || 44100);
  const length = Math.max(1, Math.round(sampleRate * Math.max(0.05, durationSec)));
  const buffer = ctx.createBuffer(2, length, sampleRate);

  const preDelayFrames = Math.min(length - 1, Math.round(ROOM_PREDELAY_SEC * sampleRate));
  const lpAlpha = 1 - Math.exp((-2 * Math.PI * ROOM_LP_HZ) / sampleRate);
  const hpAlpha = Math.exp((-2 * Math.PI * ROOM_HP_HZ) / sampleRate);
  const fadeStart = Math.floor(length * 0.88);
  const fadeLen = Math.max(1, length - fadeStart);

  // Subtle stereo early-reflection taps (in seconds, amplitude)
  const earlyTaps: ReadonlyArray<readonly [number, number]> = [
    [0.007, 0.42],
    [0.011, -0.34],
    [0.016, 0.28],
    [0.021, -0.22],
  ];

  const seeds = [0x1f2e3d4c, 0x5a6b7c8d] as const;
  let peak = 0;

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let state = seeds[ch];
    let lp = 0;
    let hpPrevIn = 0;
    let hpPrevOut = 0;

    for (let i = preDelayFrames; i < length; i++) {
      // Deterministic xorshift32 white noise in [-1, 1]
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      const white = ((state >>> 0) / 0xffffffff) * 2 - 1;

      const t = (i - preDelayFrames) / sampleRate;
      const env = Math.exp(-t / ROOM_DECAY_TAU_SEC);

      // Gentle 1-pole low-pass + high-pass to emulate a warm studio room
      lp += lpAlpha * (white - lp);
      const hp = hpAlpha * (hpPrevOut + lp - hpPrevIn);
      hpPrevIn = lp;
      hpPrevOut = hp;

      let sample = hp * env;
      if (i >= fadeStart) {
        const tail = 1 - (i - fadeStart) / fadeLen;
        sample *= tail;
      }
      data[i] = sample;
    }

    for (let k = 0; k < earlyTaps.length; k++) {
      const [tapSec, amp] = earlyTaps[k];
      // Slight L/R time offset (~1.1 ms) widens the room image naturally
      const frame = Math.round((tapSec + ch * 0.0011) * sampleRate);
      if (frame >= 0 && frame < length) {
        data[frame] += amp * (ch === 0 ? 1 : -0.92);
      }
    }

    for (let i = 0; i < length; i++) {
      const abs = Math.abs(data[i]);
      if (abs > peak) peak = abs;
    }
  }

  if (peak > 1e-6) {
    const norm = 0.85 / peak;
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) data[i] *= norm;
    }
  }

  return buffer;
}

/**
 * Manages the per-AudioContext master bus, gentle DynamicsCompressorNode,
 * and parallel Room Reverb ConvolverNode send.
 */
export class DrumMasterBus {
  private ctx: AudioContext | null = null;
  private dest: AudioNode | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private convolver: ConvolverNode | null = null;
  private reverbWet: GainNode | null = null;
  private roomAmbience: number;

  constructor(initialRoomAmbience = DEFAULT_ROOM_AMBIENCE) {
    this.roomAmbience = clamp01(initialRoomAmbience);
  }

  getRoomAmbience(): number {
    return this.roomAmbience;
  }

  setRoomAmbience(wet: number): void {
    this.roomAmbience = clamp01(wet);
    if (!this.reverbWet || !this.ctx) return;
    const now = this.ctx.currentTime;
    try {
      this.reverbWet.gain.cancelScheduledValues(now);
      if (typeof this.reverbWet.gain.setTargetAtTime === "function") {
        this.reverbWet.gain.setTargetAtTime(this.roomAmbience, now, 0.015);
      } else {
        this.reverbWet.gain.setValueAtTime(this.roomAmbience, now);
      }
    } catch {
      this.reverbWet.gain.value = this.roomAmbience;
    }
  }

  /** Ensure the FX chain is built for `ctx` and return the Master Bus input node. */
  ensure(ctx: AudioContext, destination?: AudioNode): GainNode {
    const finalDest = destination ?? ctx.destination;
    if (this.ctx === ctx && this.dest === finalDest && this.masterGain) {
      return this.masterGain;
    }

    this.dispose();
    this.ctx = ctx;
    this.dest = finalDest;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 1;

    // Gentle drum-bus glue compressor (prevents clipping without squashing transients)
    let outputStage: AudioNode = finalDest;
    if (typeof ctx.createDynamicsCompressor === "function") {
      const comp = ctx.createDynamicsCompressor();
      const now = ctx.currentTime;
      setParam(comp.threshold, -14, now);
      setParam(comp.knee, 18, now);
      setParam(comp.ratio, 3, now);
      setParam(comp.attack, 0.006, now);
      setParam(comp.release, 0.14, now);
      comp.connect(finalDest);
      this.compressor = comp;
      outputStage = comp;
    }

    // Dry path: Master Bus -> Compressor -> Destination
    masterGain.connect(outputStage);

    // Parallel Room Reverb send: Master Bus -> Convolver (procedural 0.45s IR) -> Wet Gain -> Compressor
    if (typeof ctx.createConvolver === "function" && typeof ctx.createBuffer === "function") {
      try {
        const convolver = ctx.createConvolver();
        convolver.normalize = true;
        convolver.buffer = generateRoomImpulseResponse(ctx, ROOM_REVERB_DURATION_SEC);
        const wet = ctx.createGain();
        wet.gain.value = this.roomAmbience;
        masterGain.connect(convolver);
        convolver.connect(wet);
        wet.connect(outputStage);
        this.convolver = convolver;
        this.reverbWet = wet;
      } catch {
        this.convolver = null;
        this.reverbWet = null;
      }
    }

    this.masterGain = masterGain;
    return masterGain;
  }

  /** Diagnostic/test inspection of active bus nodes. */
  nodes(): {
    masterGain: GainNode | null;
    compressor: DynamicsCompressorNode | null;
    convolver: ConvolverNode | null;
    reverbWet: GainNode | null;
  } {
    return {
      masterGain: this.masterGain,
      compressor: this.compressor,
      convolver: this.convolver,
      reverbWet: this.reverbWet,
    };
  }

  dispose(): void {
    disconnectSafe(this.masterGain);
    disconnectSafe(this.convolver);
    disconnectSafe(this.reverbWet);
    disconnectSafe(this.compressor);
    this.ctx = null;
    this.masterGain = null;
    this.compressor = null;
    this.convolver = null;
    this.reverbWet = null;
  }
}

function setParam(param: AudioParam | undefined, value: number, when: number): void {
  if (!param) return;
  if (typeof param.setValueAtTime === "function") {
    param.setValueAtTime(value, when);
  } else {
    param.value = value;
  }
}

function disconnectSafe(node: AudioNode | null): void {
  if (!node) return;
  try {
    node.disconnect();
  } catch {
    /* already disconnected */
  }
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_ROOM_AMBIENCE;
  return Math.max(0, Math.min(1, value));
}
