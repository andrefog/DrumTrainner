/**
 * Start Screen background music player & reactive Web Audio AnalyserNode visualizer helpers.
 * - Resolves asset URLs safely with `import.meta.env.BASE_URL`.
 * - Connects complete Web Audio graph: `source -> analyser -> gain -> ctx.destination`.
 * - Safe under React StrictMode (no duplicate createMediaElementSource, clean per-instance lifecycle).
 * - Pure visualizer math (`computeVisualizerBarLevels`) runs 60fps zero-alloc and is unit-testable.
 */

export const START_THEME_AUDIO_PATH = "audio/theme-start.mp3";
export const START_THEME_FADE_OUT_MS = 5000;
export const VISUALIZER_BAR_COUNT = 24;

/** Resolves a public asset path cleanly against Vite's BASE_URL (avoids 404 on subpath deploys). */
export function resolvePublicAssetUrl(relativePath: string): string {
  const rawBase =
    (typeof import.meta !== "undefined" &&
      (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL) ||
    "/";
  const base = rawBase.endsWith("/") ? rawBase : `${rawBase}/`;
  const clean = relativePath.replace(/^\/+/, "");
  return `${base}${clean}`;
}

export const START_THEME_AUDIO_URL = resolvePublicAssetUrl(START_THEME_AUDIO_PATH);

/**
 * Pure frame step for the Start Screen footer EQ bars.
 * - When `isPlaying` is true and `frequencyData` is present: maps bass (kick), mids (snare/guitar),
 *   and highs (cymbals) into normalized bar levels [0.08..1.0] with fast attack / smooth release.
 * - When paused or stopped: smoothly interpolates into a calm, slow organic idle wave.
 */
export function computeVisualizerBarLevels(params: {
  isPlaying: boolean;
  frequencyData: Uint8Array | null;
  barCount: number;
  prevLevels: Float32Array;
  outLevels: Float32Array;
  nowSec: number;
  dtSec: number;
}): Float32Array {
  const { isPlaying, frequencyData, barCount, prevLevels, outLevels, nowSec, dtSec } = params;
  const clampedDt = Math.max(0.001, Math.min(0.1, dtSec));

  if (!isPlaying || !frequencyData || frequencyData.length === 0) {
    const blend = 1 - Math.exp(-3.2 * clampedDt);
    for (let i = 0; i < barCount; i++) {
      const waveA = Math.sin(nowSec * 0.85 + i * 0.42);
      const waveB = Math.sin(nowSec * 0.48 - i * 0.27);
      const target = 0.14 + 0.08 * (0.5 + 0.5 * waveA) + 0.05 * (0.5 + 0.5 * waveB);
      const prev = prevLevels[i] ?? target;
      outLevels[i] = clampLevel(prev + (target - prev) * blend);
    }
    return outLevels;
  }

  const maxBin = Math.max(1, Math.min(frequencyData.length - 1, Math.floor(frequencyData.length * 0.72)));
  const attack = 1 - Math.exp(-22 * clampedDt);
  const release = 1 - Math.exp(-8.5 * clampedDt);

  for (let i = 0; i < barCount; i++) {
    const norm = i / Math.max(1, barCount - 1);
    const warped = Math.pow(norm, 1.35);
    const binStart = Math.floor(warped * (maxBin - 1));
    const nextNorm = Math.min(1, (i + 1) / Math.max(1, barCount - 1));
    const binEnd = Math.max(binStart, Math.floor(Math.pow(nextNorm, 1.35) * maxBin));

    let sum = 0;
    let count = 0;
    for (let b = binStart; b <= binEnd && b < frequencyData.length; b++) {
      sum += frequencyData[b];
      count += 1;
    }
    const avg = count > 0 ? sum / count / 255 : 0;

    const eqTilt = 0.88 + norm * 0.34;
    const rawTarget = Math.min(1, 0.1 + Math.pow(avg * eqTilt, 1.08) * 0.94);

    const prev = prevLevels[i] ?? 0.15;
    const rate = rawTarget > prev ? attack : release;
    outLevels[i] = clampLevel(prev + (rawTarget - prev) * rate);
  }

  return outLevels;
}

function clampLevel(value: number): number {
  if (!Number.isFinite(value)) return 0.12;
  return Math.max(0.08, Math.min(1, value));
}

export type StartThemeState = {
  isPlaying: boolean;
  autoplayBlocked: boolean;
  mutedByVolume: boolean;
};

type StateListener = (state: StartThemeState) => void;

/** Guard ensuring `createMediaElementSource` is never called twice on the same HTMLAudioElement. */
const MEDIA_SOURCES = new WeakMap<HTMLAudioElement, MediaElementAudioSourceNode>();

/**
 * Manages looped playback of the Start Screen rock theme through:
 * `HTMLAudioElement -> MediaElementAudioSourceNode -> AnalyserNode -> GainNode -> AudioContext.destination`.
 */
export class StartScreenAudioPlayer {
  private audio: HTMLAudioElement | null = null;
  private ctx: AudioContext | null = null;
  private source: MediaElementAudioSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private gain: GainNode | null = null;
  private freqBins: Uint8Array<ArrayBuffer> | null = null;

  private targetVolume = 0.7225;
  private isPlayingState = false;
  private autoplayBlocked = false;
  private disposed = false;
  private fadeTimer: number | null = null;
  private fadeRaf: number | null = null;
  private gestureCleanup: (() => void) | null = null;
  private listeners = new Set<StateListener>();

  constructor(private readonly src: string = START_THEME_AUDIO_URL) {}

  subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    listener(this.snapshot());
    return () => this.listeners.delete(listener);
  }

  snapshot(): StartThemeState {
    return {
      isPlaying: this.isPlayingState,
      autoplayBlocked: this.autoplayBlocked,
      mutedByVolume: this.targetVolume <= 0.001,
    };
  }

  /** Updates effective gain from Global Settings (`masterVolume * backingVolume`). */
  setVolume(masterVolume: number, backingVolume: number): void {
    const next = Math.max(0, Math.min(1, masterVolume * backingVolume));
    this.targetVolume = next;
    if (this.gain && this.ctx && this.fadeTimer == null && this.fadeRaf == null) {
      const now = this.ctx.currentTime;
      this.gain.gain.cancelScheduledValues(now);
      this.gain.gain.setTargetAtTime(Math.max(0.0001, next), now, 0.03);
    } else if (this.audio && !this.gain) {
      this.audio.volume = next;
    }
    this.emit();
  }

  /** Reads live FFT frequency magnitudes into a reusable buffer (zero allocations). */
  readFrequencyData(): Uint8Array | null {
    if (!this.isPlayingState || !this.analyser || !this.freqBins) return null;
    this.analyser.getByteFrequencyData(this.freqBins);
    return this.freqBins;
  }

  /** Attempts autoplay on Start Screen mount; arms a silent first-gesture listener if blocked. */
  async tryAutoplay(): Promise<boolean> {
    if (this.disposed) return false;
    this.clearFadeTimer();
    const ok = await this.startPlayback(false);
    if (!ok && !this.disposed) {
      this.autoplayBlocked = true;
      this.armFirstGestureAutoplay();
      this.emit();
    }
    return ok;
  }

  async play(): Promise<boolean> {
    if (this.disposed) return false;
    this.autoplayBlocked = false;
    this.clearGestureListener();
    this.clearFadeTimer();
    return this.startPlayback(true);
  }

  pause(): void {
    this.autoplayBlocked = false;
    this.clearGestureListener();
    this.clearFadeTimer();
    if (this.audio) {
      this.audio.pause();
    }
    this.isPlayingState = false;
    this.emit();
  }

  async toggle(): Promise<boolean> {
    if (this.isPlayingState) {
      this.pause();
      return false;
    }
    return this.play();
  }

  /** Smoothly fades out over `durationMs` (default 1.6s) with perceptual exponential curve before pausing. */
  fadeOutAndStop(durationMs = START_THEME_FADE_OUT_MS): void {
    this.clearGestureListener();
    this.autoplayBlocked = false;
    // Already fading out -> let the active smooth fade finish untouched
    if (this.fadeTimer != null || this.fadeRaf != null) return;
    if (!this.audio || !this.isPlayingState) {
      this.isPlayingState = false;
      this.emit();
      return;
    }

    const durMs = Math.max(150, durationMs);
    const fadeSec = durMs / 1000;
    this.isPlayingState = false;
    this.emit();

    if (this.gain && this.ctx && this.ctx.state === "running") {
      const now = this.ctx.currentTime;
      const startGain = Math.max(0.001, this.gain.gain.value || this.targetVolume);
      const param = this.gain.gain;
      param.cancelScheduledValues(now);
      param.setValueAtTime(startGain, now);
      // Perceptually smooth exponential fade down to silence
      param.exponentialRampToValueAtTime(0.0001, now + fadeSec);
      this.fadeTimer = window.setTimeout(() => {
        this.fadeTimer = null;
        if (this.audio) {
          this.audio.pause();
        }
      }, durMs + 60);
      return;
    }

    // Fallback when playing directly via HTMLAudioElement (no GainNode)
    const audio = this.audio;
    const startVol = Math.max(0, Math.min(1, audio.volume || this.targetVolume));
    const t0 = performance.now();
    const step = (nowMs: number) => {
      const p = Math.min(1, (nowMs - t0) / durMs);
      const eased = (1 - p) * (1 - p);
      audio.volume = Math.max(0, startVol * eased);
      if (p < 1 && !this.disposed) {
        this.fadeRaf = window.requestAnimationFrame(step);
      } else {
        this.fadeRaf = null;
        audio.pause();
        audio.volume = this.targetVolume;
      }
    };
    this.fadeRaf = window.requestAnimationFrame(step);
  }

  dispose(): void {
    this.disposed = true;
    this.clearGestureListener();
    this.clearFadeTimer();
    if (this.audio) {
      this.audio.pause();
      this.audio.removeAttribute("src");
      this.audio.load();
      this.audio = null;
    }
    try {
      this.source?.disconnect();
      this.analyser?.disconnect();
      this.gain?.disconnect();
    } catch {
      /* already disconnected */
    }
    this.source = null;
    this.analyser = null;
    this.gain = null;
    this.freqBins = null;
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.isPlayingState = false;
    this.listeners.clear();
  }

  private ensureGraph(): HTMLAudioElement | null {
    if (typeof Audio === "undefined") return null;
    if (!this.audio) {
      const el = new Audio();
      el.loop = true;
      el.preload = "auto";
      if (/^https?:\/\//i.test(this.src)) {
        el.crossOrigin = "anonymous";
      }
      el.src = this.src;
      el.addEventListener("ended", () => {
        if (!el.loop) {
          this.isPlayingState = false;
          this.emit();
        }
      });
      this.audio = el;
    }

    if (!this.ctx && typeof window !== "undefined") {
      const Ctor =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctor) {
        try {
          const ctx = new Ctor();
          const source = MEDIA_SOURCES.get(this.audio) ?? ctx.createMediaElementSource(this.audio);
          MEDIA_SOURCES.set(this.audio, source);

          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          analyser.smoothingTimeConstant = 0.78;

          const gain = ctx.createGain();
          gain.gain.setValueAtTime(Math.max(0.0001, this.targetVolume), ctx.currentTime);

          // Complete graph: source -> analyser -> gain -> destination
          source.connect(analyser);
          analyser.connect(gain);
          gain.connect(ctx.destination);

          this.ctx = ctx;
          this.source = source;
          this.analyser = analyser;
          this.gain = gain;
          this.freqBins = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
        } catch {
          // Safe fallback: play directly through HTMLAudioElement without Web Audio graph
          this.audio.volume = this.targetVolume;
        }
      } else {
        this.audio.volume = this.targetVolume;
      }
    }

    return this.audio;
  }

  private async startPlayback(fromUserGesture: boolean): Promise<boolean> {
    const audio = this.ensureGraph();
    if (!audio) return false;

    if (this.ctx && this.ctx.state === "suspended") {
      try {
        await this.ctx.resume();
      } catch {
        if (!fromUserGesture) return false;
      }
    }

    // If Web Audio context stayed suspended before a user gesture, let autoplay fallback arm gesture listener
    if (this.ctx && this.ctx.state !== "running" && !fromUserGesture) {
      return false;
    }

    if (this.gain && this.ctx) {
      const now = this.ctx.currentTime;
      const target = Math.max(0.0001, this.targetVolume);
      this.gain.gain.cancelScheduledValues(now);
      this.gain.gain.setValueAtTime(Math.min(target, 0.001), now);
      this.gain.gain.linearRampToValueAtTime(target, now + 0.18);
    } else {
      audio.volume = this.targetVolume;
    }

    try {
      await audio.play();
      if (this.disposed) {
        audio.pause();
        return false;
      }
      this.isPlayingState = true;
      this.autoplayBlocked = false;
      this.emit();
      return true;
    } catch {
      this.isPlayingState = false;
      this.emit();
      return false;
    }
  }

  private armFirstGestureAutoplay(): void {
    if (this.gestureCleanup || typeof window === "undefined") return;
    const onGesture = (event: Event) => {
      const target = event.target as HTMLElement | null;
      // If user clicked the Play/Pause button itself, let its own click handler control playback & persistence
      if (target?.closest?.("[data-theme-toggle='1']")) {
        this.clearGestureListener();
        return;
      }
      this.clearGestureListener();
      if (!this.disposed && !this.isPlayingState) {
        void this.startPlayback(true);
      }
    };
    window.addEventListener("pointerdown", onGesture, { passive: true });
    window.addEventListener("keydown", onGesture, { passive: true });
    this.gestureCleanup = () => {
      window.removeEventListener("pointerdown", onGesture);
      window.removeEventListener("keydown", onGesture);
    };
  }

  private clearGestureListener(): void {
    if (this.gestureCleanup) {
      this.gestureCleanup();
      this.gestureCleanup = null;
    }
  }

  private clearFadeTimer(): void {
    if (this.fadeTimer != null) {
      window.clearTimeout(this.fadeTimer);
      this.fadeTimer = null;
    }
    if (this.fadeRaf != null) {
      window.cancelAnimationFrame(this.fadeRaf);
      this.fadeRaf = null;
    }
  }

  private emit(): void {
    const snap = this.snapshot();
    for (const listener of this.listeners) listener(snap);
  }
}
