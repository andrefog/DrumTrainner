import type { SignalsmithStretchNode } from "signalsmith-stretch";

/** Unity gain before STFT; StemMixer's master bus applies 0.85 headroom + soft limiter uniformly at all rates. */
export const STRETCH_MIX_HEADROOM = 1;

export type StemBufferInput = {
  buffer: AudioBuffer;
  gain: number;
};

export type StereoMix = {
  left: Float32Array;
  right: Float32Array;
  sampleRate: number;
  duration: number;
};

export type StretchSyncResult = "ok" | "superseded" | "empty" | "unsupported";
export type StretchPlayRequest = {
  when: number;
  offsetSec: number;
  rate: number;
  duration: number;
  loopStart?: number;
  loopEnd?: number;
};

/**
 * Sum all audible stems into a single stereo PCM buffer at `targetSampleRate` (AudioContext.sampleRate)
 * with headroom/peak protection. Resamples stems whose sampleRate differs (e.g. Demucs 44.1 kHz
 * in a 48 kHz AudioContext) so SignalsmithStretch stays 100% locked to AudioClock with zero drift.
 */
export function sumStereoStems(
  entries: readonly StemBufferInput[],
  targetSampleRate?: number,
  headroom = STRETCH_MIX_HEADROOM,
): StereoMix | null {
  const active = entries.filter((entry) => entry.gain > 1e-4 && entry.buffer.length > 0);
  if (!active.length) return null;

  const sampleRate = targetSampleRate && targetSampleRate > 0 ? targetSampleRate : active[0].buffer.sampleRate;
  let maxLength = 0;
  for (const item of active) {
    const outLen =
      item.buffer.sampleRate === sampleRate
        ? item.buffer.length
        : Math.max(1, Math.round((item.buffer.length * sampleRate) / item.buffer.sampleRate));
    if (outLen > maxLength) maxLength = outLen;
  }
  if (maxLength <= 0) return null;

  const left = new Float32Array(maxLength);
  const right = new Float32Array(maxLength);

  for (const { buffer, gain } of active) {
    const scaled = gain * headroom;
    const ch0 = buffer.getChannelData(0);
    const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : ch0;
    const srcLen = ch0.length;
    if (buffer.sampleRate === sampleRate) {
      for (let i = 0; i < srcLen; i++) {
        left[i] += ch0[i] * scaled;
        right[i] += ch1[i] * scaled;
      }
    } else {
      // Linear resampling from buffer.sampleRate (e.g. 44100 Hz Demucs) to AudioContext.sampleRate (e.g. 48000 Hz)
      const ratio = buffer.sampleRate / sampleRate;
      const outLen = Math.min(maxLength, Math.max(1, Math.round(srcLen / ratio)));
      const last = srcLen - 1;
      for (let i = 0; i < outLen; i++) {
        const pos = i * ratio;
        const idx = pos | 0;
        if (idx >= last) {
          left[i] += ch0[last] * scaled;
          right[i] += ch1[last] * scaled;
        } else {
          const frac = pos - idx;
          left[i] += (ch0[idx] + (ch0[idx + 1] - ch0[idx]) * frac) * scaled;
          right[i] += (ch1[idx] + (ch1[idx + 1] - ch1[idx]) * frac) * scaled;
        }
      }
    }
  }

  // Soft-protect against digital clipping before entering the STFT stretcher.
  let peak = 0;
  for (let i = 0; i < maxLength; i++) {
    const al = Math.abs(left[i]);
    const ar = Math.abs(right[i]);
    if (al > peak) peak = al;
    if (ar > peak) peak = ar;
  }
  if (peak > 0.96) {
    const scale = 0.96 / peak;
    for (let i = 0; i < maxLength; i++) {
      left[i] *= scale;
      right[i] *= scale;
    }
  }

  return {
    left,
    right,
    sampleRate,
    duration: maxLength / sampleRate,
  };
}

/**
 * Real-time AudioWorklet + WASM time-stretcher powered by `signalsmith-stretch`.
 * Keeps a single stereo worklet per AudioContext, caches the current summed mix,
 * and allows glitch-free live BPM changes via `.schedule()` without rebuilding buffers.
 */
export class StretchPlayer {
  private ctx: AudioContext | null = null;
  private destination: AudioNode | null = null;
  private node: SignalsmithStretchNode | null = null;
  private initPromise: Promise<SignalsmithStretchNode | null> | null = null;
  private loadedKey = "";
  private loadedDuration = 0;
  private uploadSeq = 0;
  private playSeq = 0;
  private active = false;

  /** True when the current AudioContext supports AudioWorklet-based time-stretching. */
  static isSupported(ctx: AudioContext | null): boolean {
    return Boolean(ctx && "audioWorklet" in ctx && ctx.audioWorklet && typeof AudioWorkletNode !== "undefined");
  }

  isPlaying(): boolean {
    return this.active;
  }

  /** Clear cached mix key (e.g. when a new song is loaded). */
  invalidate() {
    this.loadedKey = "";
    this.loadedDuration = 0;
    this.uploadSeq += 1;
    this.stop();
    if (this.node) {
      void this.node.dropBuffers();
    }
  }

  /** Immediately silence the stretcher without tearing down the AudioWorkletNode. */
  stop() {
    this.playSeq += 1;
    this.active = false;
    if (!this.node || !this.ctx) return;
    void this.node.schedule({ active: false, output: this.ctx.currentTime });
  }

  /**
   * Ensure the worklet is loaded, upload the summed stereo mix if it changed,
   * and schedule playback from a live clock callback (`getRequest`) right when ready.
   * Querying the clock after async worklet/buffer upload prevents any startup offset drift.
   */
  async sync(
    ctx: AudioContext,
    destination: AudioNode,
    mixKey: string,
    buildMix: () => StereoMix | null,
    getRequest: () => StretchPlayRequest | null,
  ): Promise<StretchSyncResult> {
    if (!StretchPlayer.isSupported(ctx)) return "unsupported";
    const myPlaySeq = ++this.playSeq;

    // Fast path: worklet and exact mix buffer are already loaded — zero async wait, instant BPM update!
    if (this.node && this.ctx === ctx && this.loadedKey === mixKey && this.loadedDuration > 0) {
      this.reconnectIfNeeded(destination);
      const req = getRequest();
      if (!req || req.offsetSec >= this.loadedDuration - 0.02) {
        this.stop();
        return "empty";
      }
      this.schedulePlayback(this.node, req, this.loadedDuration);
      this.active = true;
      return "ok";
    }

    const node = await this.ensureNode(ctx, destination);
    if (myPlaySeq !== this.playSeq) return "superseded";
    if (!node) return "unsupported";

    if (this.loadedKey !== mixKey) {
      const myUploadSeq = ++this.uploadSeq;
      const mix = buildMix();
      if (myPlaySeq !== this.playSeq || myUploadSeq !== this.uploadSeq) return "superseded";
      if (!mix) {
        this.active = false;
        return "empty";
      }
      const duration = mix.duration;
      await node.dropBuffers();
      if (myPlaySeq !== this.playSeq || myUploadSeq !== this.uploadSeq) return "superseded";
      await node.addBuffers([mix.left, mix.right], [mix.left.buffer, mix.right.buffer]);
      if (myPlaySeq !== this.playSeq || myUploadSeq !== this.uploadSeq) return "superseded";
      this.loadedKey = mixKey;
      this.loadedDuration = duration;
    }

    if (myPlaySeq !== this.playSeq) return "superseded";
    const liveReq = getRequest();
    if (!liveReq || liveReq.offsetSec >= this.loadedDuration - 0.02) {
      this.active = false;
      return "empty";
    }

    this.schedulePlayback(node, liveReq, this.loadedDuration);
    this.active = true;
    return "ok";
  }

  /** Schedule a live rate change without reloading buffers (returns false if node/mix isn't ready). */
  updateLiveRate(
    ctx: AudioContext,
    mixKey: string,
    filePosSec: number,
    rate: number,
    loop?: { a: number; b: number } | null,
  ): boolean {
    if (!this.active || !this.node || this.ctx !== ctx || this.loadedKey !== mixKey) return false;
    if (filePosSec >= this.loadedDuration - 0.02) {
      this.stop();
      return true;
    }
    const now = ctx.currentTime;
    this.schedulePlayback(
      this.node,
      {
        when: now,
        offsetSec: Math.max(0, filePosSec),
        rate,
        duration: this.loadedDuration,
        ...(loop && loop.b > loop.a ? { loopStart: loop.a, loopEnd: Math.min(this.loadedDuration, loop.b) } : {}),
      },
      this.loadedDuration,
    );
    return true;
  }

  private schedulePlayback(node: SignalsmithStretchNode, req: StretchPlayRequest, duration: number) {
    const offset = Math.max(0, Math.min(duration, req.offsetSec));
    const rate = Math.max(0.05, req.rate);
    const now = this.ctx?.currentTime ?? req.when;
    // Do NOT pass `outputTime` to SignalsmithStretch.schedule(): v1.3.2 shifts out segments
    // with `output <= outputTime`, so omitting `outputTime` makes it use the worklet's `currentTime`.
    if (req.when > now + 0.01) {
      void node.schedule({
        output: Math.max(0, now - 0.01),
        active: false,
      });
    }
    const hasLoop =
      req.loopStart != null &&
      req.loopEnd != null &&
      Number.isFinite(req.loopStart) &&
      Number.isFinite(req.loopEnd) &&
      req.loopEnd > req.loopStart + 0.05;
    void node.schedule({
      output: req.when,
      active: true,
      input: offset,
      rate,
      semitones: 0,
      ...(hasLoop
        ? {
            loopStart: Math.max(0, req.loopStart!),
            loopEnd: Math.min(duration, req.loopEnd!),
          }
        : {}),
    });
  }

  private reconnectIfNeeded(destination: AudioNode) {
    if (!this.node || this.destination === destination) return;
    try {
      this.node.disconnect();
    } catch {
      /* ignore */
    }
    this.node.connect(destination);
    this.destination = destination;
  }

  private async ensureNode(ctx: AudioContext, destination: AudioNode): Promise<SignalsmithStretchNode | null> {
    if (this.node && this.ctx === ctx) {
      this.reconnectIfNeeded(destination);
      return this.node;
    }
    if (this.ctx !== ctx) {
      this.node = null;
      this.initPromise = null;
      this.loadedKey = "";
      this.loadedDuration = 0;
      this.ctx = ctx;
    }
    if (!this.initPromise) {
      this.initPromise = (async () => {
        try {
          const { default: SignalsmithStretch } = await import("signalsmith-stretch");
          // Keep numberOfInputs: 1 (unconnected) so SignalsmithStretch's inactive branch sees
          // inputs = [] instead of undefined while still running strictly in sample-buffer mode.
          const created = await SignalsmithStretch(ctx, {
            numberOfInputs: 1,
            numberOfOutputs: 1,
            outputChannelCount: [2],
          });
          await created.configure({ preset: "default" });
          created.connect(destination);
          this.node = created;
          this.destination = destination;
          return created;
        } catch (err) {
          console.warn("[StretchPlayer] SignalsmithStretch init failed:", err);
          this.initPromise = null;
          return null;
        }
      })();
    }
    return this.initPromise;
  }
}
