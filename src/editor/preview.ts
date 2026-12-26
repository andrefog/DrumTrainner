import { AudioClock } from "../audio/AudioClock";
import { Synth, bindSynthToGlobalAudio, shouldScheduleFlamHit } from "../audio/Synth";
import type { DrumSampleEngine } from "../engine/drumSampleEngine";
import { LOOKAHEAD_S } from "../pieces/mapping";
import { transportFromSong } from "../song/time";
import { songToScore } from "../song/toScore";
import type { Hand, PieceId } from "../types/score";
import type { EditorDoc } from "./types";

type Hit = { beat: number; piece: PieceId; vel: number; graceHand?: Hand; flam?: boolean };

/**
 * Editor audition. Musical time comes from its own AudioContext clock.
 * A lookahead schedules drum hits through the shared sample engine (with synth fallback);
 * the playhead is read from the clock on the animation frame.
 */
export class EditorPreview {
  readonly clock = new AudioClock();
  onEnded: (() => void) | null = null;
  private readonly synth: Synth;
  private readonly unsubAudio: () => void;
  private readonly backing = new BackingVoice();
  private hits: Hit[] = [];
  private fired = new Set<string>();
  private cursor = 0;
  private endBeat = 4;
  private backingEnabled = false;

  constructor(sampleEngine?: DrumSampleEngine) {
    this.synth = new Synth(this.clock, sampleEngine);
    this.unsubAudio = bindSynthToGlobalAudio(this.synth);
    this.clock.bind(this.synth, () => this.schedule(), () => {});
    this.clock.metronome = true;
    this.clock.guide = false;
    this.clock.hitSound = false;
  }

  get drumSamples(): DrumSampleEngine {
    return this.synth.sampleEngine;
  }

  setMetronome(on: boolean) {
    this.clock.metronome = on;
  }

  setBackingEnabled(on: boolean) {
    this.backingEnabled = on;
    if (!on) this.backing.stop();
    else if (this.clock.playing && !this.clock.paused) this.backing.start(this.clock);
  }

  async loadBacking(url: string | null) {
    await this.backing.load(this.clock, url);
    if (this.backingEnabled && this.clock.playing && !this.clock.paused) this.backing.start(this.clock);
  }

  setChart(doc: EditorDoc) {
    const live = this.clock.playing && !this.clock.paused;
    const beat = live ? this.clock.currentBeat() : this.clock.pausedBeats;
    this.clock.setTransport(transportFromSong(doc.song));
    const score = songToScore(doc.song);
    const beatsPerBar = score.timeSignature[0] || 4;
    this.clock.bpm = score.bpm;
    this.clock.beatsPerBar = beatsPerBar;
    this.endBeat = Math.max(1, doc.barCount) * beatsPerBar;
    const rawHits: Hit[] = score.notes
      .map((note) => ({
        beat: note.bar * beatsPerBar + note.t,
        piece: note.piece,
        vel: note.vel ?? 100,
        ...(note.graceHand && note.piece !== "kick" ? { graceHand: note.graceHand } : {}),
      }))
      .sort((a, b) => a.beat - b.beat);
    this.hits = rawHits.map((hit) => ({
      ...hit,
      flam: shouldScheduleFlamHit(rawHits, hit),
    }));
    this.pruneFired();
    if (live) this.clock.reanchor(beat);
    this.placeCursor(live ? beat - 0.05 : beat);
  }

  /** @returns whether the preview is playing after the call. */
  async toggle(): Promise<boolean> {
    if (this.clock.playing && !this.clock.paused) {
      this.clock.pause();
      this.backing.stop();
      return false;
    }
    if (this.clock.currentBeat() >= this.endBeat - 0.02) {
      this.clock.stop();
      this.fired.clear();
      this.cursor = 0;
    }
    const ok = await this.clock.play();
    if (!ok) return false;
    this.placeCursor(this.clock.currentBeat() - 0.05);
    if (this.backingEnabled) this.backing.start(this.clock);
    return true;
  }

  stop() {
    this.clock.stop();
    this.backing.stop();
    this.fired.clear();
    this.cursor = 0;
  }

  beat(): number {
    return this.clock.currentBeat();
  }

  dispose() {
    this.onEnded = null;
    this.stop();
    this.unsubAudio();
    this.synth.dispose();
    const ctx = this.clock.ctx;
    if (ctx && ctx.state !== "closed") void ctx.close();
  }

  private schedule() {
    if (!this.clock.playing || this.clock.paused) return;
    if (this.clock.currentBeat() >= this.endBeat - 0.001) {
      this.finish();
      return;
    }
    const now = this.clock.now();
    const horizon = now + LOOKAHEAD_S;
    while (this.cursor < this.hits.length) {
      const hit = this.hits[this.cursor];
      const when = this.clock.timeForBeat(hit.beat);
      if (when > horizon) break;
      const key = hitKey(hit);
      if (!this.fired.has(key) && when >= now - 0.03) {
        this.synth.hit(hit.piece, when, hit.vel, true, {
          flam: Boolean(hit.flam),
          isPreview: true,
        });
        this.fired.add(key);
      }
      this.cursor += 1;
    }
  }

  private finish() {
    this.clock.stop();
    this.backing.stop();
    this.fired.clear();
    this.cursor = 0;
    this.onEnded?.();
  }

  private placeCursor(beat: number) {
    let lo = 0;
    let hi = this.hits.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.hits[mid].beat < beat) lo = mid + 1;
      else hi = mid;
    }
    this.cursor = lo;
  }

  private pruneFired() {
    const live = new Set(this.hits.map(hitKey));
    for (const key of this.fired) {
      if (!live.has(key)) this.fired.delete(key);
    }
  }
}

function hitKey(hit: Hit): string {
  return `${hit.beat.toFixed(5)}:${hit.piece}`;
}

/** Optional song audio, started and stopped with the preview transport. */
class BackingVoice {
  private buffer: AudioBuffer | null = null;
  private source: AudioBufferSourceNode | null = null;
  private gain: GainNode | null = null;
  private loadedUrl: string | null = null;

  async load(clock: AudioClock, url: string | null) {
    if (url === this.loadedUrl) return;
    this.stop();
    this.buffer = null;
    this.loadedUrl = url;
    if (!url) return;
    try {
      const response = await fetch(url);
      if (!response.ok) return;
      const bytes = await response.arrayBuffer();
      const ctx = clock.ensure();
      this.buffer = await ctx.decodeAudioData(bytes.slice(0));
    } catch {
      this.buffer = null;
    }
  }

  start(clock: AudioClock) {
    this.stop();
    const ctx = clock.ctx;
    if (!this.buffer || !ctx) return;
    const beat = clock.currentBeat();
    const offset = Math.max(0, clock.audioTimeForBeat(beat));
    if (offset >= this.buffer.duration) return;
    const source = ctx.createBufferSource();
    source.buffer = this.buffer;
    const gain = ctx.createGain();
    gain.gain.value = 0.7;
    source.connect(gain);
    gain.connect(clock.outputNode());
    source.start(clock.timeForBeat(beat), offset);
    this.source = source;
    this.gain = gain;
  }

  stop() {
    const source = this.source;
    const gain = this.gain;
    this.source = null;
    this.gain = null;
    if (source) {
      try {
        source.stop();
      } catch {
        /* already finished */
      }
      source.disconnect();
    }
    gain?.disconnect();
  }
}
