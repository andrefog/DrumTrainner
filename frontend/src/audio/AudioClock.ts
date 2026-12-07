import { LOOKAHEAD_S, SCHEDULE_HZ } from "../pieces/mapping";
import type { Synth } from "./Synth";

type ScheduleHook = () => void;

/**
 * Master transport. Musical time is derived only from AudioContext.currentTime.
 * Lookahead scheduler (~120ms) drives metronome / guide hooks.
 */
export class AudioClock {
  ctx: AudioContext | null = null;
  playing = false;
  paused = false;
  /** AudioContext time when transport beat 0 started (adjusted for pauses) */
  origin = 0;
  /** Musical beats elapsed at last pause */
  pausedBeats = 0;
  bpm = 100;
  latencyMs = 0;
  beatsPerBar = 4;
  metronome = true;
  guide = false;
  hitSound = true;

  private _timer: number | null = null;
  private _nextBeat = 0;
  private _nextClickTime = 0;
  private synth: Synth | null = null;
  private onSchedule: ScheduleHook | null = null;
  private onPlayState: (() => void) | null = null;

  bind(synth: Synth, onSchedule: ScheduleHook, onPlayState: () => void) {
    this.synth = synth;
    this.onSchedule = onSchedule;
    this.onPlayState = onPlayState;
  }

  ensure(): AudioContext {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    return this.ctx;
  }

  now(): number {
    return this.ensure().currentTime;
  }

  /** Musical beats from transport start (AudioContext-based). */
  currentBeat(): number {
    if (!this.playing) return this.pausedBeats;
    if (this.paused) return this.pausedBeats;
    const elapsed = this.now() - this.origin;
    return this.pausedBeats + elapsed * (this.bpm / 60);
  }

  beatDuration(): number {
    return 60 / this.bpm;
  }

  /** Absolute AC time for a musical beat index. */
  timeForBeat(beat: number): number {
    const beatsFromOrigin = beat - this.pausedBeats;
    return this.origin + beatsFromOrigin * this.beatDuration();
  }

  /** Apply user latency: effective hit time = AC now - latency. */
  effectiveNow(): number {
    return this.now() - this.latencyMs / 1000;
  }

  effectiveBeat(): number {
    const eff = this.effectiveNow();
    if (!this.playing || this.paused) return this.pausedBeats;
    return this.pausedBeats + (eff - this.origin) * (this.bpm / 60);
  }

  play() {
    this.ensure();
    if (this.playing && !this.paused) return;
    if (this.paused) {
      this.origin = this.now();
      this.paused = false;
      this.playing = true;
    } else {
      this.pausedBeats = 0;
      this.origin = this.now() + 0.05;
      this.playing = true;
      this.paused = false;
      this._nextBeat = 0;
      this._nextClickTime = this.origin;
    }
    this._startScheduler();
    this.onPlayState?.();
  }

  pause() {
    if (!this.playing || this.paused) return;
    this.pausedBeats = this.currentBeat();
    this.paused = true;
    this._stopScheduler();
    this.onPlayState?.();
  }

  stop() {
    this.playing = false;
    this.paused = false;
    this.pausedBeats = 0;
    this.origin = 0;
    this._nextBeat = 0;
    this._stopScheduler();
    this.onPlayState?.();
  }

  toggle() {
    if (!this.playing || this.paused) this.play();
    else this.pause();
  }

  setBpm(bpm: number) {
    if (this.playing && !this.paused) {
      const beat = this.currentBeat();
      this.bpm = bpm;
      this.pausedBeats = beat;
      this.origin = this.now();
      this._nextBeat = Math.ceil(beat);
      this._nextClickTime = this.timeForBeat(this._nextBeat);
    } else {
      this.bpm = bpm;
    }
  }

  private _startScheduler() {
    this._stopScheduler();
    const tick = () => {
      this._scheduleAhead();
      this._timer = window.setTimeout(tick, 1000 / SCHEDULE_HZ);
    };
    tick();
  }

  private _stopScheduler() {
    if (this._timer != null) {
      clearTimeout(this._timer);
      this._timer = null;
    }
  }

  private _scheduleAhead() {
    if (!this.playing || this.paused) return;
    const horizon = this.now() + LOOKAHEAD_S;
    while (this._nextClickTime < horizon) {
      const beatInBar = this._nextBeat % this.beatsPerBar;
      if (this.metronome && this.synth) this.synth.click(this._nextClickTime, beatInBar === 0);
      this._nextBeat += 1;
      this._nextClickTime = this.timeForBeat(this._nextBeat);
    }
    this.onSchedule?.();
  }
}
