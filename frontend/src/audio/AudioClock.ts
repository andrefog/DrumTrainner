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

  private _timer: number | null = null;
  private _schedulerGen = 0;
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

  /** Position in the audio file when the transport is at `beat`. */
  audioTimeForBeat(beat: number): number {
    return musicalSecondsAtBeat(beat, this.spans()) + this.songOffsetSec;
  }

  private beatForAudioTime(audioSec: number): number {
    return beatAtMusicalSeconds(audioSec - this.songOffsetSec, this.spans());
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
    const spans = this.spans();
    let bpm = spans[0].bpm;
    for (const span of spans) {
      if (span.beat <= beat + 1e-9) bpm = span.bpm;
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

  /** Apply user latency: effective hit time = AC now - latency. */
  effectiveNow(): number {
    return this.now() - this.latencyMs / 1000;
  }

  effectiveBeat(): number {
    if (!this.playing || this.paused) return this.pausedBeats;
    const elapsed = this.effectiveNow() - this.origin;
    if (elapsed <= 0) return this.pausedBeats;
    return this.beatForAudioTime(this.audioTimeForBeat(this.pausedBeats) + fileAdvance(elapsed, this.playbackRate));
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
      const beatInBar = this._nextBeat % this.beatsPerBar;
      const audible = this.silentBeforeBeat == null || this._nextBeat >= this.silentBeforeBeat - 1e-6;
      if (this.metronome && this.synth && audible) this.synth.click(this._nextClickTime, beatInBar === 0);
      this._nextBeat += 1;
      this._nextClickTime = this.timeForBeat(this._nextBeat);
    }
    this.onSchedule?.();
  }
}
