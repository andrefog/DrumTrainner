import { AudioClock } from "../audio/AudioClock";
import { Synth, bindSynthToGlobalAudio } from "../audio/Synth";
import type { DrumSampleEngine } from "../engine/drumSampleEngine";
import { LOOKAHEAD_S } from "../pieces/mapping";
import type { PieceId } from "../types/score";
import { chartPlaybackAudio } from "./chartConvert";
import { resolveChartAudioUrl } from "./chartIo";
import type { PreviewHit } from "./flamPlayback";
import { absoluteBeatAt, beatsForBar, songDurationBeats } from "./timing";
import type { SongChart } from "./types";

type Hit = PreviewHit & { piece: PieceId };

export function buildPreviewHits(chart: SongChart, loopBar: number | null): Hit[] {
  const hits: Hit[] = [];
  for (const note of chart.notes) {
    if (loopBar != null && note.bar !== loopBar) continue;
    const beat = absoluteBeatAt(chart, note.bar, note.beat);
    const hit: Hit = { beat, piece: note.voice, vel: note.velocity };
    if (note.graceHand && note.voice !== "kick") hit.graceHand = note.graceHand;
    hits.push(hit);
  }
  return hits.sort((a, b) => a.beat - b.beat);
}

/**
 * Studio audition. Musical time comes from AudioContext.currentTime.
 * A lookahead schedules synth hits; the playhead is read from the clock on rAF.
 */
export class StudioPreview {
  readonly clock = new AudioClock();
  onEnded: (() => void) | null = null;
  private readonly synth: Synth;
  private readonly unsubAudio: () => void;
  private hits: Hit[] = [];
  private fired = new Set<string>();
  private cursor = 0;
  private endBeat = 4;
  private loopBar: number | null = null;
  private backingUrl: string | null = null;
  private backingBuffer: AudioBuffer | null = null;
  private backingSource: AudioBufferSourceNode | null = null;
  private backingGain: GainNode | null = null;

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

  setLoopBar(bar: number | null) {
    this.loopBar = bar;
  }

  async loadChart(chart: SongChart) {
    const live = this.clock.playing && !this.clock.paused;
    const beat = live ? this.clock.currentBeat() : this.clock.pausedBeats;
    this.clock.bpm = chart.bpm;
    this.clock.beatsPerBar = beatsForBar(chart, 0);
    this.clock.setTransport(null);
    this.hits = buildPreviewHits(chart, this.loopBar);
    if (this.loopBar != null) {
      const start = absoluteBeatAt(chart, this.loopBar, 0);
      this.endBeat = start + beatsForBar(chart, this.loopBar);
    } else {
      this.endBeat = songDurationBeats(chart);
    }
    this.pruneFired();
    if (live) this.clock.reanchor(beat);
    this.placeCursor(live ? beat - 0.05 : beat);
    const audio = chartPlaybackAudio(chart);
    await this.loadBacking(resolveChartAudioUrl(audio.backing));
  }

  async toggle(): Promise<boolean> {
    if (this.clock.playing && !this.clock.paused) {
      this.clock.pause();
      this.stopBacking();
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
    this.startBacking();
    return true;
  }

  stop() {
    this.clock.stop();
    this.stopBacking();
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
      if (this.loopBar != null) {
        const start = this.hits[0]?.beat ?? 0;
        this.clock.stop();
        this.clock.pausedBeats = start;
        this.fired.clear();
        this.cursor = 0;
        void this.clock.play();
        this.startBacking();
        return;
      }
      this.finish();
      return;
    }
    const now = this.clock.now();
    const horizon = now + LOOKAHEAD_S;
    while (this.cursor < this.hits.length) {
      const hit = this.hits[this.cursor];
      const when = this.clock.timeForBeat(hit.beat);
      if (when > horizon) break;
      const key = `${hit.beat.toFixed(5)}:${hit.piece}`;
      if (!this.fired.has(key) && when >= now - 0.03) {
        this.synth.hit(hit.piece, when, hit.vel, true, {
          flam: Boolean(hit.graceHand),
          isPreview: true,
        });
        this.fired.add(key);
      }
      this.cursor += 1;
    }
  }

  private finish() {
    this.clock.stop();
    this.stopBacking();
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
    const live = new Set(this.hits.map((hit) => `${hit.beat.toFixed(5)}:${hit.piece}`));
    for (const key of this.fired) {
      if (!live.has(key)) this.fired.delete(key);
    }
  }

  private async loadBacking(url: string | null) {
    if (url === this.backingUrl) return;
    this.stopBacking();
    this.backingBuffer = null;
    this.backingUrl = url;
    if (!url) return;
    try {
      const response = await fetch(url);
      if (!response.ok) return;
      const bytes = await response.arrayBuffer();
      const ctx = this.clock.ensure();
      this.backingBuffer = await ctx.decodeAudioData(bytes.slice(0));
    } catch {
      this.backingBuffer = null;
    }
  }

  private startBacking() {
    this.stopBacking();
    const ctx = this.clock.ctx;
    if (!this.backingBuffer || !ctx) return;
    const beat = this.clock.currentBeat();
    const offset = Math.max(0, this.clock.audioTimeForBeat(beat));
    if (offset >= this.backingBuffer.duration) return;
    const source = ctx.createBufferSource();
    source.buffer = this.backingBuffer;
    const gain = ctx.createGain();
    gain.gain.value = 0.7;
    source.connect(gain);
    gain.connect(ctx.destination);
    source.start(this.clock.timeForBeat(beat), offset);
    this.backingSource = source;
    this.backingGain = gain;
  }

  private stopBacking() {
    const source = this.backingSource;
    const gain = this.backingGain;
    this.backingSource = null;
    this.backingGain = null;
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
