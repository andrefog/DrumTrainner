import { LOOKAHEAD_S, SCHEDULE_HZ } from "../pieces/mapping";
import {
  beatAtMusicalSeconds,
  musicalSecondsAtBeat,
  transportStartBeat,
  type TempoSpan,
} from "../song/time";
import { clampSpeed } from "../train/speed";
import type { Synth } from "./Synth";
import { fileAdvance, stretchedDelta } from "./transport";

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

  setLatency(ms: number) {
    this.latencyMs = ms;
  }
  beatsPerBar = 4;
  /**
   * Quarter-note tempo map for an imported chart. Null keeps the original
   * constant-BPM clock used by presets.
   */
  tempoMap: TempoSpan[] | null = null;
  /** Positive values delay the chart against the audio file. */
  songOffsetSec = 0;
  /** Beat at audio position 0. Negative when the chart is offset later. */
  startBeat = 0;
  metronome = false;
  guide = false;
  hitSound = true;

  setMetronome(on: boolean) {
    this.metronome = on;
  }

  setGuide(on: boolean) {
    this.guide = on;
  }

  setHitSound(on: boolean) {
    this.hitSound = on;
  }
  /** 1 keeps the original tempo. Slower rates stretch file time without changing pitch. */
  playbackRate = 1;
  /** Metronome stays quiet before this beat so the stick count-off is the only click. */
  silentBeforeBeat: number | null = null;
  /** Active continuous unrolled A–B loop span in musical beats (null when not looping a section). */
  loopBeatSpan: { readonly startBeat: number; readonly endBeat: number } | null = null;

  private _timer: number | null = null;
  private _schedulerGen = 0;
  private _nextBeat = 0;
  private _nextClickTime = 0;
  private masterGainNode: GainNode | null = null;
  private masterGainCtx: AudioContext | null = null;
  private _masterVolume = 0.85;
  private _masterMuted = false;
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

  /**
   * Unified master output GainNode connected directly before `ctx.destination`.
   * Every audio source (stems, WAV drum samples, metronome/count-in, pad hits, WaitMode, Studio)
   * routes through this single node so Master Volume & Master Mute govern the entire app.
   */
  outputNode(): AudioNode {
    const ctx = this.ensure();
    if (this.masterGainNode && this.masterGainCtx === ctx) {
      return this.masterGainNode;
    }
    if (typeof ctx.createGain === "function") {
      const gain = ctx.createGain();
      gain.gain.value = this.effectiveMasterGain();
      gain.connect(ctx.destination);
      this.masterGainNode = gain;
      this.masterGainCtx = ctx;
      return gain;
    }
    return ctx.destination;
  }

  /** Smoothly update unified master volume & mute using `setTargetAtTime` (click-free). */
  setMasterGain(volume: number, muted: boolean) {
    this._masterVolume = Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : 0.85;
    this._masterMuted = Boolean(muted);
    const target = this.effectiveMasterGain();
    const node = this.masterGainNode;
    const ctx = this.masterGainCtx;
    if (!node || !ctx) return;
    try {
      if (typeof node.gain.setTargetAtTime === "function") {
        node.gain.setTargetAtTime(target, ctx.currentTime, 0.015);
      } else {
        node.gain.value = target;
      }
    } catch {
      node.gain.value = target;
    }
  }

  effectiveMasterGain(): number {
    return this._masterMuted ? 0 : this._masterVolume;
  }

  getMasterGain(): { volume: number; muted: boolean; effective: number } {
    return {
      volume: this._masterVolume,
      muted: this._masterMuted,
      effective: this.effectiveMasterGain(),
    };
  }

  now(): number {
    return this.ensure().currentTime;
  }

  /**
   * Constant tempo, or the imported map when it actually changes speed
   * or shifts the chart against the audio.
   */
  setTransport(transport: { tempos: TempoSpan[]; offsetSec: number } | null) {
    const simple = !transport || (transport.tempos.length <= 1 && transport.offsetSec === 0);
    if (simple) {
      this.tempoMap = null;
      this.songOffsetSec = 0;
      this.startBeat = 0;
      if (transport?.tempos[0]) this.bpm = transport.tempos[0].bpm;
      return;
    }
    this.tempoMap = transport.tempos;
    this.songOffsetSec = transport.offsetSec;
    this.bpm = transport.tempos[0]?.bpm ?? this.bpm;
    this.startBeat = transportStartBeat(transport.tempos, transport.offsetSec);
  }

  /**
   * Move the chart against the audio without restarting the file.
   * The file position stays put; the musical beat (and the notes) shift.
   */
  setSongOffsetSec(offsetSec: number) {
    const filePos = this.audioTimeForBeat(this.currentBeat());
    this.songOffsetSec = offsetSec;
    this.startBeat = transportStartBeat(this.spans(), offsetSec);
    const beat = this.beatForAudioTime(filePos);
    const live = this.playing && !this.paused;
    this.pausedBeats = beat;
    if (live) {
      this.origin = this.now();
      this._nextBeat = Math.ceil(beat - 1e-6);
      this._nextClickTime = this.timeForBeat(this._nextBeat);
    }
  }

  private spans(): TempoSpan[] {
    if (this.tempoMap?.length) return this.tempoMap;
    return [{ beat: 0, bpm: this.bpm }];
  }

  private rawAudioTimeForBeat(beat: number): number {
    return musicalSecondsAtBeat(beat, this.spans()) + this.songOffsetSec;
  }

  private rawBeatForAudioTime(audioSec: number): number {
    return beatAtMusicalSeconds(audioSec - this.songOffsetSec, this.spans());
  }

  /**
   * Enable or disable an unrolled monotonic A–B section loop.
   * While active, `currentBeat()`, `audioTimeForBeat()`, and `timeForBeat()` advance monotonically
   * across cycles while `projectedBeat()` and `projectedAudioTimeForBeat()` fold cleanly into `[startBeat, endBeat)`.
   */
  setLoopBeatSpan(span: { startBeat: number; endBeat: number } | null) {
    const valid =
      span && Number.isFinite(span.startBeat) && Number.isFinite(span.endBeat) && span.endBeat - span.startBeat > 1e-4
        ? { startBeat: Math.max(0, span.startBeat), endBeat: span.endBeat }
        : null;
    const same =
      (this.loopBeatSpan === null && valid === null) ||
      (this.loopBeatSpan !== null &&
        valid !== null &&
        Math.abs(this.loopBeatSpan.startBeat - valid.startBeat) < 1e-4 &&
        Math.abs(this.loopBeatSpan.endBeat - valid.endBeat) < 1e-4);
    if (same) return;

    const live = this.playing && !this.paused;
    const localBeat = this.projectedBeat(live ? this.currentBeat() : this.pausedBeats);
    this.loopBeatSpan = valid;
    this.pausedBeats = localBeat;
    if (live) {
      this.origin = this.now();
      this._nextBeat = Math.ceil(localBeat - 1e-6);
      this._nextClickTime = this.timeForBeat(this._nextBeat);
    }
  }

  /** Projected visual/chart beat inside `[startBeat, endBeat)` when a section loop is active. */
  projectedBeat(beat = this.currentBeat()): number {
    const span = this.loopBeatSpan;
    if (!span || beat < span.startBeat) return beat;
    const len = span.endBeat - span.startBeat;
    if (!(len > 1e-4)) return beat;
    const offset = ((beat - span.startBeat) % len + len) % len;
    return span.startBeat + offset;
  }

  /** Projected file position in seconds inside `[aSec, bSec)` for stems and UI progress bar. */
  projectedAudioTimeForBeat(beat = this.currentBeat()): number {
    return this.rawAudioTimeForBeat(this.projectedBeat(beat));
  }

  /** Audio file boundaries `{ a, b }` for the active unrolled section loop, or null. */
  loopFileSpan(): { a: number; b: number } | null {
    const span = this.loopBeatSpan;
    if (!span) return null;
    const a = Math.max(0, this.rawAudioTimeForBeat(span.startBeat));
    const b = Math.max(a, this.rawAudioTimeForBeat(span.endBeat));
    if (b - a <= 1e-4) return null;
    return { a, b };
  }

  /** Continuous unrolled musical time in seconds for `beat` (monotonic across section loop wraps). */
  audioTimeForBeat(beat: number): number {
    const span = this.loopBeatSpan;
    if (!span || beat <= span.startBeat) return this.rawAudioTimeForBeat(beat);
    const loopBeats = span.endBeat - span.startBeat;
    if (!(loopBeats > 1e-4)) return this.rawAudioTimeForBeat(beat);
    const startSec = this.rawAudioTimeForBeat(span.startBeat);
    const endSec = this.rawAudioTimeForBeat(span.endBeat);
    const loopSec = endSec - startSec;
    if (!(loopSec > 1e-4)) return this.rawAudioTimeForBeat(beat);
    const cycle = Math.floor((beat - span.startBeat) / loopBeats);
    const localBeat = span.startBeat + (beat - span.startBeat - cycle * loopBeats);
    return startSec + cycle * loopSec + (this.rawAudioTimeForBeat(localBeat) - startSec);
  }

  /** Convert an audio file timestamp (or unrolled musical second) into a musical beat. */
  beatForAudioTime(audioSec: number): number {
    const span = this.loopBeatSpan;
    if (!span) return this.rawBeatForAudioTime(audioSec);
    const loopBeats = span.endBeat - span.startBeat;
    const startSec = this.rawAudioTimeForBeat(span.startBeat);
    const endSec = this.rawAudioTimeForBeat(span.endBeat);
    const loopSec = endSec - startSec;
    if (!(loopBeats > 1e-4) || !(loopSec > 1e-4) || audioSec <= startSec) {
      return this.rawBeatForAudioTime(audioSec);
    }
    const cycle = Math.floor((audioSec - startSec) / loopSec);
    const localSec = startSec + (audioSec - startSec - cycle * loopSec);
    return span.startBeat + cycle * loopBeats + (this.rawBeatForAudioTime(localSec) - span.startBeat);
  }

  /** Raw chart beat for an audio file position (ignoring any active loop unrolling). */
  rawBeatForFileTime(fileSec: number): number {
    return this.rawBeatForAudioTime(fileSec);
  }

  /** Musical beats from transport start (AudioContext-based). */
  currentBeat(): number {
    if (!this.playing || this.paused) return this.pausedBeats;
    const elapsed = this.now() - this.origin;
    if (elapsed <= 0) return this.pausedBeats;
    const file = this.audioTimeForBeat(this.pausedBeats) + fileAdvance(elapsed, this.playbackRate);
    return this.beatForAudioTime(file);
  }

  beatDuration(beat = this.pausedBeats): number {
    const projected = this.projectedBeat(beat);
    const spans = this.spans();
    let bpm = spans[0].bpm;
    for (const span of spans) {
      if (span.beat <= projected + 1e-9) bpm = span.bpm;
      else break;
    }
    return 60 / bpm;
  }

  /** Absolute AC time for a musical beat index, stretched by the playback rate. */
  timeForBeat(beat: number): number {
    const delta = this.audioTimeForBeat(beat) - this.audioTimeForBeat(this.pausedBeats);
    return this.origin + stretchedDelta(delta, this.playbackRate);
  }

  setPlaybackRate(rate: number) {
    const next = clampSpeed(rate);
    const live = this.playing && !this.paused;
    const beat = live ? this.currentBeat() : this.pausedBeats;
    this.playbackRate = next;
    this.pausedBeats = beat;
    if (live) {
      this.origin = this.now();
      this._nextBeat = Math.ceil(beat - 1e-6);
      this._nextClickTime = this.timeForBeat(this._nextBeat);
    }
  }

  /**
   * Start the transport so musical time begins at `originAc`.
   * Used by the count-in: clicks happen first, then the downbeat lands on this time.
   */
  beginAt(originAc: number) {
    this.ensure();
    this.playing = true;
    this.paused = false;
    this.origin = originAc;
    this._nextBeat = Math.ceil(this.pausedBeats - 1e-6);
    this._nextClickTime = this.timeForBeat(this._nextBeat);
    this._startScheduler();
    this.onPlayState?.();
  }

  /** Jump directly to a musical beat. Pass keepPlaying to stay in time instead of pausing. */
  seekBeat(beat: number, keepPlaying: boolean) {
    const target = Number.isFinite(beat) ? Math.max(0, beat) : 0;
    this.freshStart = false;
    this.pausedBeats = target;
    if (keepPlaying && this.playing && !this.paused) {
      this.origin = this.now();
      this._nextBeat = Math.ceil(target - 1e-6);
      this._nextClickTime = this.timeForBeat(this._nextBeat);
      this.onPlayState?.();
      return;
    }
    this.playing = false;
    this.paused = true;
    this._nextBeat = Math.ceil(target - 1e-6);
    this._stopScheduler();
    this.onPlayState?.();
  }

  /** Jump the file position. Pass keepPlaying to stay in time instead of pausing. */
  seekFile(filePos: number, keepPlaying: boolean) {
    this.seekBeat(this.beatForAudioTime(Math.max(0, filePos)), keepPlaying);
  }

  /** Apply user output latency: effective heard/visual time = AC now - latency. */
  effectiveNow(): number {
    return this.now() - this.latencyMs / 1000;
  }

  /**
   * Compensated musical beat used by visuals (2D/3D highway, sheet playhead) and hit judgment.
   * Allows negative preroll beats before 0:00 while output latency (e.g. Bluetooth) catches up
   * so opening notes travel smoothly onto the hit line without freezing or clipping.
   */
  effectiveBeat(): number {
    if (!this.playing || this.paused) return this.pausedBeats;
    const elapsed = this.effectiveNow() - this.origin;
    const file = this.audioTimeForBeat(this.pausedBeats) + elapsed * clampSpeed(this.playbackRate);
    return this.beatForAudioTime(file);
  }

  /** Projected visual/sheet beat inside `[startBeat, endBeat)` with output latency applied. */
  projectedEffectiveBeat(): number {
    return this.projectedBeat(this.effectiveBeat());
  }

  /**
   * Resume on the user gesture before any buffer is scheduled.
   * Chrome drops AudioBufferSourceNodes started while the context is still suspended,
   * which leaves only the metronome click.
   */
  /** Set by parkStopped so the next play() begins there instead of startBeat. */
  freshStart = false;

  async play(): Promise<boolean> {
    const ctx = this.ensure();
    if (ctx.state === "suspended") {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }
    if (ctx.state !== "running") return false;
    this.synth?.preloadSamples?.();
    if (this.playing && !this.paused) return true;
    if (this.paused && !this.freshStart) {
      this.origin = this.now();
      this.paused = false;
      this.playing = true;
      this._nextBeat = Math.ceil(this.pausedBeats - 1e-6);
      this._nextClickTime = this.timeForBeat(this._nextBeat);
    } else {
      if (!this.freshStart) this.pausedBeats = this.startBeat;
      this.freshStart = false;
      this.origin = this.now() + 0.05;
      this.playing = true;
      this.paused = false;
      this._nextBeat = Math.ceil(this.pausedBeats - 1e-6);
      this._nextClickTime = this.timeForBeat(this._nextBeat);
    }
    this._startScheduler();
    this.onPlayState?.();
    return true;
  }

  pause() {
    if (!this.playing || this.paused) return;
    this.freshStart = false;
    this.pausedBeats = this.currentBeat();
    this.paused = true;
    this._stopScheduler();
    this.onPlayState?.();
  }

  /** Park at a musical beat, including a negative count-off lead. The next play() starts there. */
  cueBeat(beat: number) {
    if (!Number.isFinite(beat)) return;
    this.playing = false;
    this.paused = false;
    this.freshStart = true;
    this.pausedBeats = beat;
    this._nextBeat = Math.ceil(beat - 1e-6);
    this._stopScheduler();
    this.onPlayState?.();
  }

  /** Park a stopped transport at a file position. The next play() starts there. */
  parkStopped(filePos: number) {
    const beat = this.beatForAudioTime(Math.max(0, filePos));
    this.playing = false;
    this.paused = false;
    this.freshStart = true;
    this.pausedBeats = beat;
    this._nextBeat = Math.ceil(beat - 1e-6);
    this._stopScheduler();
    this.onPlayState?.();
  }

  /**
   * Park a stopped transport at a file position. The next play() resumes here
   * instead of at the beginning. Used to skip a long intro.
   */
  cueFilePosition(filePos: number): number {
    const beat = this.beatForAudioTime(Math.max(0, filePos));
    this.playing = false;
    this.paused = true;
    this.pausedBeats = beat;
    this._nextBeat = Math.ceil(beat - 1e-6);
    this._stopScheduler();
    return beat;
  }

  stop() {
    this.playing = false;
    this.paused = false;
    this.freshStart = false;
    this.pausedBeats = this.startBeat;
    this.origin = 0;
    this._nextBeat = this.startBeat;
    this._stopScheduler();
    this.onPlayState?.();
  }

  /**
   * Keep `beat` as the current position after a tempo-map edit and
   * refresh the metronome cursor. Does not start or stop playback.
   */
  reanchor(beat: number) {
    const live = this.playing && !this.paused;
    this.pausedBeats = beat;
    if (!live) return;
    this.origin = this.now();
    this._nextBeat = Math.ceil(beat - 1e-6);
    this._nextClickTime = this.timeForBeat(this._nextBeat);
  }

  async toggle(): Promise<boolean> {
    if (!this.playing || this.paused) return this.play();
    this.pause();
    return true;
  }

  setBpm(bpm: number) {
    const live = this.playing && !this.paused;
    const beat = live ? this.currentBeat() : this.pausedBeats;
    this.tempoMap = null;
    this.songOffsetSec = 0;
    this.startBeat = 0;
    this.bpm = bpm;
    const kept = Math.max(0, beat);
    this.pausedBeats = kept;
    if (live) {
      this.origin = this.now();
      this._nextBeat = Math.ceil(kept - 1e-6);
      this._nextClickTime = this.timeForBeat(this._nextBeat);
    }
  }

  private _startScheduler() {
    this._stopScheduler();
    const generation = this._schedulerGen;
    const tick = () => {
      if (generation !== this._schedulerGen) return;
      this._scheduleAhead();
      if (generation !== this._schedulerGen) return;
      this._timer = window.setTimeout(tick, 1000 / SCHEDULE_HZ);
    };
    tick();
  }

  private _stopScheduler() {
    this._schedulerGen += 1;
    if (this._timer != null) {
      clearTimeout(this._timer);
      this._timer = null;
    }
  }

  private _scheduleAhead() {
    if (!this.playing || this.paused) return;
    const horizon = this.now() + LOOKAHEAD_S;
    let guard = 0;
    while (this._nextClickTime < horizon && guard < 64) {
      guard += 1;
      const localBeat = this.projectedBeat(this._nextBeat);
      const beatInBar = Math.round(localBeat) % this.beatsPerBar;
      const audible = this.silentBeforeBeat == null || this._nextBeat >= this.silentBeforeBeat - 1e-6;
      if (this.metronome && this.synth && audible) this.synth.click(this._nextClickTime, beatInBar === 0);
      this._nextBeat += 1;
      this._nextClickTime = this.timeForBeat(this._nextBeat);
    }
    this.onSchedule?.();
  }
}
