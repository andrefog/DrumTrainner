import type { AudioClock } from "../audio/AudioClock";
import type { Synth } from "../audio/Synth";
import { LOOKAHEAD_S, MIN_FUTURE_BARS } from "../pieces/mapping";
import type { Note, RuntimeNote, Score, Section } from "../types/score";

/** Infinite pattern instantiation — always keep ≥6 future bars queued. */
export class ScoreLoop {
  score: Score | null = null;
  /** Presets repeat. An imported chart plays through once. */
  once = false;
  patternBars = 1;
  active: RuntimeNote[] = [];
  private _uid = 1;
  private _genThroughBar = -1;

  constructor(
    private clock: AudioClock,
    private synth: Synth,
  ) {}

  load(score: Score, once = false) {
    this.score = score;
    this.once = once;
    this.patternBars = Math.max(
      1,
      score.sections.reduce((m, s) => Math.max(m, s.startBar + s.barCount), 1),
    );
    this.resetQueue();
  }

  resetQueue() {
    this.active = [];
    this._genThroughBar = -1;
    this._uid = 1;
  }

  sectionAtBar(absBar: number): { section: Section; localBar: number } {
    const local = this.once
      ? Math.max(0, Math.min(this.patternBars - 1, absBar))
      : ((absBar % this.patternBars) + this.patternBars) % this.patternBars;
    const secs = this.score!.sections;
    for (let i = secs.length - 1; i >= 0; i--) {
      const s = secs[i];
      if (local >= s.startBar && local < s.startBar + s.barCount) return { section: s, localBar: local };
    }
    return { section: secs[0], localBar: local };
  }

  nextSectionPreview(absBar: number) {
    const { section, localBar } = this.sectionAtBar(absBar);
    const secs = this.score!.sections;
    const idx = secs.findIndex((s) => s.id === section.id);
    const next = secs[(idx + 1) % secs.length];
    const barsLeft = section.startBar + section.barCount - localBar;
    return { current: section, next, barsLeft, localBar };
  }

  notesForLocalBar(localBar: number): Note[] {
    return this.score!.notes.filter((n) => n.bar === localBar);
  }

  ensureFuture(currentBeat: number) {
    if (!this.score) return;
    const currentBar = Math.floor(currentBeat / this.clock.beatsPerBar);
    const target = currentBar + MIN_FUTURE_BARS;
    while (this._genThroughBar < target) {
      this._genThroughBar += 1;
      this._spawnBar(this._genThroughBar);
    }
    const dropBefore = currentBeat - 3;
    this.active = this.active.filter((n) => n.beat >= dropBefore);
  }

  scheduleGuideWindow() {
    if (!this.clock.guide || !this.clock.playing || this.clock.paused) return;
    const now = this.clock.now();
    const horizon = now + LOOKAHEAD_S + 0.02;
    for (const note of this.active) {
      if (note._guided || note.hit) continue;
      const when = this.clock.timeForBeat(note.beat);
      if (when < now - 0.02) continue;
      if (when > horizon) continue;
      this.synth.hit(note.piece, when, Math.max(40, (note.vel || 100) * 0.65));
      note._guided = true;
    }
  }

  private _spawnBar(absBar: number) {
    if (absBar < 0) return;
    if (this.once && absBar >= this.patternBars) return;
    const local = this.once
      ? absBar
      : ((absBar % this.patternBars) + this.patternBars) % this.patternBars;
    const patternNotes = this.notesForLocalBar(local);
    for (const pn of patternNotes) {
      const beat = absBar * this.clock.beatsPerBar + pn.t;
      this.active.push({
        id: this._uid++,
        piece: pn.piece,
        absBar,
        t: pn.t,
        beat,
        vel: pn.vel || 100,
        hit: false,
        missed: false,
        judgment: null,
      });
    }
  }

  upcomingUnhit(pieceId: string, aroundBeat: number, windowBeats: number): RuntimeNote | null {
    let best: RuntimeNote | null = null;
    let bestAbs = Infinity;
    for (const note of this.active) {
      if (note.hit || note.missed) continue;
      if (note.piece !== pieceId) continue;
      const d = note.beat - aroundBeat;
      const abs = Math.abs(d);
      if (abs <= windowBeats && abs < bestAbs) {
        best = note;
        bestAbs = abs;
      }
    }
    return best;
  }
}
