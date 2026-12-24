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

export type ScheduledLoopHit = {
  hit: Hit;
  unrolledBeat: number;
};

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
 * Pure lookahead window collector for seamless continuous loops.
 * Given an unrolled beat window `(afterBeat, upToBeat]` over a loop span `[loopStart, loopEnd)`,
 * returns every hit whose unrolled beat falls inside the window — including hits in the
 * NEXT loop cycle whenever the lookahead horizon crosses `loopEnd`.
 */
export function collectLoopWindowHits(
  hits: readonly Hit[],
  loopStart: number,
  loopEnd: number,
  afterBeat: number,
  upToBeat: number,
): ScheduledLoopHit[] {
  const loopLen = loopEnd - loopStart;
  if (!(loopLen > 1e-4) || hits.length === 0 || upToBeat <= afterBeat) return [];

  const firstCycle = Math.max(0, Math.floor((afterBeat - loopStart) / loopLen));
  const lastCycle = Math.max(firstCycle, Math.floor((upToBeat - loopStart) / loopLen));
  const out: ScheduledLoopHit[] = [];

  for (let cycle = firstCycle; cycle <= lastCycle; cycle += 1) {
    const cycleOrigin = loopStart + cycle * loopLen;
    for (let i = 0; i < hits.length; i += 1) {
      const hit = hits[i]!;
      const localOffset = hit.beat - loopStart;
      if (localOffset < -1e-6 || localOffset >= loopLen - 1e-6) continue;
      const unrolledBeat = cycleOrigin + Math.max(0, localOffset);
      if (unrolledBeat > afterBeat + 1e-6 && unrolledBeat <= upToBeat + 1e-6) {
        out.push({ hit, unrolledBeat });
      }
    }
  }
  return out;
}

/**
 * Studio audition. Musical time comes strictly from `AudioContext.currentTime`.
 * Uses continuous unrolled loop spans on `AudioClock` plus a lookahead scheduler
 * (`LOOKAHEAD_S`) so hits at beat 0 of the next cycle are pre-scheduled BEFORE
 * the previous cycle finishes — zero gap, zero stop/restart stutter, and zero
 * buffer reloads across loop boundaries.
 */
export class StudioPreview {
  readonly clock = new AudioClock();
  onEnded: (() => void) | null = null;
  private readonly synth: Synth;
  private readonly unsubAudio: () => void;
  private hits: Hit[] = [];
  private loopStartBeat = 0;
  private loopEndBeat = 4;
  private scheduledUpToBeat = -Infinity;
  private loopBar: number | null = null;
  private hearAudio = true;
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

  setHearAudio(on: boolean) {
    if (this.hearAudio === on) return;
    this.hearAudio = on;
    if (!on) {
      this.stopBacking();
    } else if (this.clock.playing && !this.clock.paused) {
      this.startBacking();
    }
  }

  async loadChart(chart: SongChart) {
    const live = this.clock.playing && !this.clock.paused;
    const prevProjected = this.clock.projectedBeat(live ? this.clock.currentBeat() : this.clock.pausedBeats);
    const prevSpanStart = this.loopStartBeat;
    const prevSpanEnd = this.loopEndBeat;

    this.clock.bpm = chart.bpm;
    this.clock.beatsPerBar = beatsForBar(chart, 0);
    this.clock.setTransport(null);
    this.hits = buildPreviewHits(chart, this.loopBar);

    if (this.loopBar != null) {
      const start = absoluteBeatAt(chart, this.loopBar, 0);
      this.loopStartBeat = start;
      this.loopEndBeat = start + Math.max(0.25, beatsForBar(chart, this.loopBar));
    } else {
      this.loopStartBeat = 0;
      this.loopEndBeat = Math.max(0.25, songDurationBeats(chart));
    }

    const spanChanged =
      Math.abs(prevSpanStart - this.loopStartBeat) > 1e-4 ||
      Math.abs(prevSpanEnd - this.loopEndBeat) > 1e-4;

    this.clock.setLoopBeatSpan({ startBeat: this.loopStartBeat, endBeat: this.loopEndBeat });

    if (live) {
      if (spanChanged) {
        const clamped =
          prevProjected >= this.loopStartBeat && prevProjected < this.loopEndBeat
            ? prevProjected
            : this.loopStartBeat;
        this.clock.reanchor(clamped);
        this.scheduledUpToBeat = clamped - 1e-4;
      } else {
        const nowBeat = this.clock.currentBeat();
        // Keep monotonic cursor intact so already-scheduled hits don't double-fire on live note edits.
        if (!Number.isFinite(this.scheduledUpToBeat) || this.scheduledUpToBeat < nowBeat - 1) {
          this.scheduledUpToBeat = nowBeat - 1e-4;
        }
      }
    } else {
      const clamped =
        prevProjected >= this.loopStartBeat && prevProjected < this.loopEndBeat
          ? prevProjected
          : this.loopStartBeat;
      this.clock.pausedBeats = clamped;
      this.scheduledUpToBeat = clamped - 1e-4;
    }

    const audio = chartPlaybackAudio(chart);
    await this.loadBacking(resolveChartAudioUrl(audio.backing));
    if (live && spanChanged && this.hearAudio && this.backingBuffer) {
      this.startBacking();
    }
  }

  async toggle(): Promise<boolean> {
    if (this.clock.playing && !this.clock.paused) {
      this.clock.pause();
      this.stopBacking();
      return false;
    }
    const startAt =
      this.clock.pausedBeats >= this.loopStartBeat && this.clock.pausedBeats < this.loopEndBeat - 1e-4
        ? this.clock.pausedBeats
        : this.loopStartBeat;
    this.clock.cueBeat(startAt);
    this.scheduledUpToBeat = startAt - 1e-4;
    const ok = await this.clock.play();
    if (!ok) return false;
    // Immediately schedule the first lookahead window so beat 0 triggers cleanly on start.
    this.schedule();
    this.startBacking();
    return true;
  }

  stop() {
    this.clock.stop();
    this.stopBacking();
    this.scheduledUpToBeat = this.loopStartBeat - 1e-4;
  }

  /** Visual playhead beat projected cleanly inside the active loop span `[loopStartBeat, loopEndBeat)`. */
  beat(): number {
    return this.clock.projectedBeat(this.clock.currentBeat());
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
    const now = this.clock.now();
    const horizon = now + LOOKAHEAD_S;
    const currentBeat = this.clock.currentBeat();
    const currentMusicalSec = this.clock.audioTimeForBeat(currentBeat);
    const horizonBeat = this.clock.beatForAudioTime(currentMusicalSec + (horizon - now));

    const fromBeat = Number.isFinite(this.scheduledUpToBeat)
      ? Math.max(this.scheduledUpToBeat, currentBeat - 0.1)
      : currentBeat - 1e-4;

    if (horizonBeat <= fromBeat + 1e-6) return;

    const due = collectLoopWindowHits(
      this.hits,
      this.loopStartBeat,
      this.loopEndBeat,
      fromBeat,
      horizonBeat,
    );

    for (let i = 0; i < due.length; i += 1) {
      const { hit, unrolledBeat } = due[i]!;
      const when = this.clock.timeForBeat(unrolledBeat);
      if (when >= now - 0.03) {
        this.synth.hit(hit.piece, when, hit.vel, true, {
          flam: Boolean(hit.graceHand),
          isPreview: true,
        });
      }
    }

    this.scheduledUpToBeat = horizonBeat;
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
    if (!this.hearAudio || !this.backingBuffer || !ctx) return;
    const beat = this.clock.currentBeat();
    const projectedBeat = this.clock.projectedBeat(beat);
    const offset = Math.max(0, this.clock.projectedAudioTimeForBeat(beat));
    if (offset >= this.backingBuffer.duration) return;
    const source = ctx.createBufferSource();
    source.buffer = this.backingBuffer;
    const loopFile = this.clock.loopFileSpan();
    if (loopFile && loopFile.b > loopFile.a + 0.05 && loopFile.a < this.backingBuffer.duration) {
      source.loop = true;
      source.loopStart = loopFile.a;
      source.loopEnd = Math.min(this.backingBuffer.duration, loopFile.b);
    }
    const gain = ctx.createGain();
    gain.gain.value = 0.7;
    source.connect(gain);
    gain.connect(ctx.destination);
    source.start(this.clock.timeForBeat(projectedBeat), offset);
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
