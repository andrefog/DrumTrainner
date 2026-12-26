import type { AudioClock } from "../audio/AudioClock";
import { shouldScheduleFlamHit, type Synth } from "../audio/Synth";
import { inferAutoSticking, isFootPiece } from "../notation/sticking";
import { LOOKAHEAD_S, MIN_FUTURE_BARS } from "../pieces/mapping";
import type { Hand, Note, PieceId, RuntimeNote, Score, Section } from "../types/score";
import { chordUnhitAt, closestUnhit, closestUnhitAny, collectOverdue, indexNotesByBar } from "./noteLookup";

export type SectionLoopBeatSpan = {
  readonly startBeat: number;
  readonly endBeat: number;
};

type LoopSourceNote = {
  readonly sourceIdx: number;
  readonly note: Note;
  readonly offsetBeat: number;
};

/**
 * Infinite pattern & unrolled section-loop instantiation.
 * Always keeps a sliding window ahead (`>= MIN_FUTURE_BARS`) and retains the previous cycle
 * behind the playhead so early, exact, and slightly late hits across loop wraps never miss.
 */
export class ScoreLoop {
  score: Score | null = null;
  /** Presets repeat. An imported chart plays through once unless a section loop is active. */
  once = false;
  patternBars = 1;
  active: RuntimeNote[] = [];
  sectionLoop: SectionLoopBeatSpan | null = null;

  private _uid = 1;
  private _genThroughBar = -1;
  private byBar = new Map<number, Note[]>();
  private loopSourceNotes: LoopSourceNote[] = [];
  private spawnedLoopCycles = new Set<number>();
  private autoHandLookup: Map<string, Hand> | null = null;
  private autoStickingEnabled = false;
  private piecesInChart = new Set<PieceId>();
  /** Beat-sorted view of `active`. Null until the next lookup after a spawn or drop. */
  private sorted: RuntimeNote[] | null = null;
  /** Earliest beat still in `active`. Lets the frame loop skip the drop scan. */
  private minBeat = Infinity;

  constructor(
    private clock: AudioClock,
    private synth: Synth,
  ) {}

  load(score: Score, once = false) {
    this.score = score;
    this.once = once;
    this.sectionLoop = null;
    this.loopSourceNotes = [];
    this.spawnedLoopCycles.clear();
    this.patternBars = Math.max(
      1,
      score.sections.reduce((m, s) => Math.max(m, s.startBar + s.barCount), 1),
    );
    this.byBar = indexNotesByBar(score.notes);
    this.autoHandLookup = null;
    this.piecesInChart = new Set(score.notes.map((n) => n.piece));
    this.resetQueue();
  }

  /**
   * Configure an unrolled continuous A–B section loop `[startBeat, endBeat)`.
   * Materializes virtual note instances per cycle (`"${sourceIdx}_cycle_${cycle}"`) across a sliding
   * window (`cycle - 1`, `cycle`, `cycle + 1` and >= `MIN_FUTURE_BARS` ahead) with zero resets on wrap.
   */
  setSectionLoop(span: SectionLoopBeatSpan | null, currentBeat?: number) {
    const valid =
      span && Number.isFinite(span.startBeat) && Number.isFinite(span.endBeat) && span.endBeat - span.startBeat > 1e-4
        ? { startBeat: Math.max(0, span.startBeat), endBeat: span.endBeat }
        : null;
    const same =
      (this.sectionLoop === null && valid === null) ||
      (this.sectionLoop !== null &&
        valid !== null &&
        Math.abs(this.sectionLoop.startBeat - valid.startBeat) < 1e-4 &&
        Math.abs(this.sectionLoop.endBeat - valid.endBeat) < 1e-4);
    if (same) return;

    this.sectionLoop = valid;
    this.rebuildLoopSourceNotes();
    const beat = currentBeat ?? this.clock.currentBeat();
    const fromBar = Math.max(0, Math.floor(beat / Math.max(1, this.clock.beatsPerBar)));
    this.resetQueue(fromBar);
    if (this.score) this.ensureFuture(beat);
  }

  /** Active unrolled cycle indices currently materialized in memory (diagnostics & tests). */
  activeLoopCycles(): number[] {
    return [...this.spawnedLoopCycles].sort((a, b) => a - b);
  }

  /** Project a continuous beat back into the chart's local beat range when a section loop is active. */
  projectBeat(continuousBeat: number): number {
    const span = this.sectionLoop;
    if (!span || continuousBeat < span.startBeat) return continuousBeat;
    const len = span.endBeat - span.startBeat;
    if (!(len > 1e-4)) return continuousBeat;
    return span.startBeat + (((continuousBeat - span.startBeat) % len) + len) % len;
  }

  /** Lazily computes heuristic auto-sticking for the loaded score without interrupting playback. */
  setAutoSticking(enabled: boolean) {
    this.autoStickingEnabled = enabled;
    if (!enabled || !this.score) return;
    this.ensureAutoHandLookup();
    if (!this.autoHandLookup) return;
    const bpb = Math.max(1, this.clock.beatsPerBar);
    for (const note of this.active) {
      if (note.hand || note.autoHand || isFootPiece(note.piece)) continue;
      const projectedBeat = this.projectBeat(note.beat);
      const rawBar = Math.floor(projectedBeat / bpb);
      const localBar = this.once
        ? rawBar
        : ((rawBar % this.patternBars) + this.patternBars) % this.patternBars;
      const localT = projectedBeat - rawBar * bpb;
      const hit = this.autoHandLookup.get(autoHandKey(localBar, localT, note.piece));
      if (hit) note.autoHand = hit;
    }
  }

  private ensureAutoHandLookup() {
    if (this.autoHandLookup || !this.score) return;
    const annotated = inferAutoSticking(this.score.notes, {
      bpm: this.score.bpm,
      beatsPerBar: this.score.timeSignature[0] || 4,
    });
    const map = new Map<string, Hand>();
    for (const n of annotated) {
      if (!n.hand || isFootPiece(n.piece)) continue;
      map.set(autoHandKey(n.bar, n.t, n.piece), n.hand);
    }
    this.autoHandLookup = map;
  }

  private rebuildLoopSourceNotes() {
    this.loopSourceNotes = [];
    const span = this.sectionLoop;
    if (!span || !this.score) return;
    const bpb = Math.max(1, this.clock.beatsPerBar);
    const totalPatternBeats = this.patternBars * bpb;
    const startBar = Math.max(0, Math.floor((span.startBeat - 1e-4) / bpb));
    const endBar = Math.max(startBar, Math.ceil((span.endBeat + 1e-4) / bpb));

    let sourceIdx = 0;
    for (let bar = startBar; bar < endBar; bar++) {
      if (this.once && bar >= this.patternBars) break;
      const localBar = this.once
        ? bar
        : ((bar % this.patternBars) + this.patternBars) % this.patternBars;
      const barNotes = this.notesForLocalBar(localBar);
      for (const note of barNotes) {
        const noteBeat = bar * bpb + note.t;
        if (!this.once && noteBeat >= totalPatternBeats + span.endBeat) continue;
        if (noteBeat >= span.startBeat - 1e-4 && noteBeat < span.endBeat - 1e-4) {
          this.loopSourceNotes.push({
            sourceIdx: sourceIdx++,
            note,
            offsetBeat: Math.max(0, noteBeat - span.startBeat),
          });
        }
      }
    }
    this.loopSourceNotes.sort((a, b) => a.offsetBeat - b.offsetBeat || a.sourceIdx - b.sourceIdx);
  }

  /** True if the loaded score contains at least one note for `pieceId`. O(1) lookup. */
  hasPiece(pieceId: PieceId): boolean {
    return this.piecesInChart.has(pieceId);
  }

  resetQueue(fromBar = 0) {
    this.active = [];
    this.sorted = null;
    this.minBeat = Infinity;
    this._genThroughBar = Math.max(-1, Math.floor(fromBar) - 1);
    this.spawnedLoopCycles.clear();
    this._uid = 1;
  }

  sectionAtBar(absBar: number): { section: Section; localBar: number } {
    const bpb = Math.max(1, this.clock.beatsPerBar);
    const effectiveBar = this.sectionLoop
      ? Math.floor(this.projectBeat(absBar * bpb) / bpb)
      : absBar;
    const local = this.once
      ? Math.max(0, Math.min(this.patternBars - 1, effectiveBar))
      : ((effectiveBar % this.patternBars) + this.patternBars) % this.patternBars;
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

  notesForLocalBar(localBar: number): readonly Note[] {
    return this.byBar.get(localBar) ?? [];
  }

  ensureFuture(currentBeat: number) {
    if (!this.score) return;
    if (this.sectionLoop) {
      this.ensureSectionLoopWindow(currentBeat);
      return;
    }
    const currentBar = Math.floor(currentBeat / this.clock.beatsPerBar);
    const target = currentBar + MIN_FUTURE_BARS;
    while (this._genThroughBar < target) {
      this._genThroughBar += 1;
      this._spawnBar(this._genThroughBar);
    }
    const dropBefore = currentBeat - 3;
    if (this.minBeat < dropBefore) this.dropOlderThan(dropBefore);
  }

  private ensureSectionLoopWindow(currentBeat: number) {
    const span = this.sectionLoop;
    if (!span) return;
    const bpb = Math.max(1, this.clock.beatsPerBar);
    const loopLen = span.endBeat - span.startBeat;
    if (!(loopLen > 1e-4)) return;

    const currentCycle =
      currentBeat >= span.startBeat ? Math.floor((currentBeat - span.startBeat) / loopLen) : 0;
    const minCycle = Math.max(0, currentCycle - 1);
    const futureHorizonBeat = Math.max(currentBeat, span.startBeat) + MIN_FUTURE_BARS * bpb;
    const futureCycle = Math.ceil((futureHorizonBeat - span.startBeat) / loopLen);
    const maxCycle = Math.max(currentCycle + 1, futureCycle);

    for (let c = minCycle; c <= maxCycle; c++) {
      if (!this.spawnedLoopCycles.has(c)) {
        this._spawnLoopCycle(c, span.startBeat, loopLen);
      }
    }

    // Drop notes strictly older than `cycleIndex - 1` (and at least 3 beats behind the playhead)
    // so late hits right after a loop wrap always match `cycle - 1` while memory stays bounded.
    const prevCycleStartBeat = span.startBeat + minCycle * loopLen;
    const dropBefore = Math.min(currentBeat - 3, prevCycleStartBeat - 1e-4);
    if (this.minBeat < dropBefore) {
      this.dropOlderThan(dropBefore);
    }
    for (const c of [...this.spawnedLoopCycles]) {
      if (c < minCycle) {
        this.spawnedLoopCycles.delete(c);
      }
    }
  }

  private _spawnLoopCycle(cycle: number, startBeat: number, loopLen: number) {
    this.spawnedLoopCycles.add(cycle);
    const bpb = Math.max(1, this.clock.beatsPerBar);
    const cycleStart = startBeat + cycle * loopLen;
    if (this.autoStickingEnabled && !this.autoHandLookup) {
      this.ensureAutoHandLookup();
    }
    for (const src of this.loopSourceNotes) {
      const pn = src.note;
      const beat = cycleStart + src.offsetBeat;
      const absBar = Math.floor(beat / bpb);
      const t = beat - absBar * bpb;
      const foot = isFootPiece(pn.piece);
      const explicitHand = foot ? undefined : pn.hand;
      const autoHand =
        foot || explicitHand || !this.autoHandLookup
          ? undefined
          : this.autoHandLookup.get(autoHandKey(pn.bar, pn.t, pn.piece));
      const runtime: RuntimeNote = {
        id: this._uid++,
        instanceId: `${src.sourceIdx}_cycle_${cycle}`,
        cycle,
        piece: pn.piece,
        absBar,
        t,
        beat,
        vel: pn.vel || 100,
        ...(explicitHand ? { hand: explicitHand } : {}),
        ...(!foot && pn.graceHand ? { graceHand: pn.graceHand } : {}),
        ...(autoHand ? { autoHand } : {}),
        hit: false,
        missed: false,
        judgment: null,
      };
      this.active.push(runtime);
      if (beat < this.minBeat) this.minBeat = beat;
      this.sorted = null;
    }
  }

  /** Chart notes heard as MIDI when the mp3 cannot be used. */
  autoVoice = false;
  /** When set, only these pieces make a chart sound. */
  voiced: ReadonlySet<string> | null = null;
  /** Optional real-time per-piece filter driven by MIDI Mix drum-group mutes/volumes. */
  guidePieceFilter: ((piece: PieceId) => boolean) | null = null;

  scheduleGuideWindow() {
    if ((!this.clock.guide && !this.autoVoice) || !this.clock.playing || this.clock.paused) return;
    const now = this.clock.now();
    const horizon = now + LOOKAHEAD_S + 0.02;
    for (const note of this.active) {
      if (note._guided || note.hit) continue;
      if (this.voiced && !this.voiced.has(note.piece)) continue;
      if (this.guidePieceFilter && !this.guidePieceFilter(note.piece)) continue;
      const when = this.clock.timeForBeat(note.beat);
      if (when < now - 0.02) continue;
      if (when > horizon) continue;
      const flam = shouldScheduleFlamHit(this.active, note);
      const velocity = Math.max(40, (note.vel || 100) * 0.65);
      if (typeof this.synth.guideHit === "function") {
        this.synth.guideHit(note.piece, when, velocity, { flam, isPreview: true });
      } else {
        this.synth.hit(note.piece, when, velocity, true, { flam, isPreview: true });
      }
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
    if (this.autoStickingEnabled && !this.autoHandLookup) {
      this.ensureAutoHandLookup();
    }
    for (const pn of patternNotes) {
      const beat = absBar * this.clock.beatsPerBar + pn.t;
      const foot = isFootPiece(pn.piece);
      const explicitHand = foot ? undefined : pn.hand;
      const autoHand =
        foot || explicitHand || !this.autoHandLookup
          ? undefined
          : this.autoHandLookup.get(autoHandKey(local, pn.t, pn.piece));
      const runtime: RuntimeNote = {
        id: this._uid++,
        piece: pn.piece,
        absBar,
        t: pn.t,
        beat,
        vel: pn.vel || 100,
        ...(explicitHand ? { hand: explicitHand } : {}),
        ...(!foot && pn.graceHand ? { graceHand: pn.graceHand } : {}),
        ...(autoHand ? { autoHand } : {}),
        hit: false,
        missed: false,
        judgment: null,
      };
      this.active.push(runtime);
      if (beat < this.minBeat) this.minBeat = beat;
      this.sorted = null;
    }
  }

  upcomingUnhit(pieceId: string, aroundBeat: number, windowBeats: number): RuntimeNote | null {
    return closestUnhit(this.ordered(), pieceId, aroundBeat, windowBeats);
  }

  upcomingUnhitAny(
    aroundBeat: number,
    windowBeats: number,
    filter: (note: RuntimeNote) => boolean,
    preferredPiece?: string,
  ): RuntimeNote | null {
    return closestUnhitAny(this.ordered(), aroundBeat, windowBeats, filter, preferredPiece);
  }

  chordAt(targetBeat: number, filter: (note: RuntimeNote) => boolean): RuntimeNote[] {
    return chordUnhitAt(this.ordered(), targetBeat, filter);
  }

  /** All distinct chart pieces at `targetBeat` (hit, missed, or pending) for diagnostic tracing. */
  allPiecesAtBeat(targetBeat: number, chordEps = 0.02): PieceId[] {
    const sorted = this.ordered();
    if (!sorted.length) return [];
    const seen = new Set<PieceId>();
    for (let i = 0; i < sorted.length; i++) {
      const note = sorted[i];
      if (note.beat < targetBeat - chordEps) continue;
      if (note.beat > targetBeat + chordEps) break;
      seen.add(note.piece);
    }
    return [...seen];
  }

  /** Unhit notes that have already left the hit window, in the order they were spawned. */
  overdue(deadlineAc: number, timeAt: (beat: number) => number): RuntimeNote[] {
    return collectOverdue(this.ordered(), deadlineAc, timeAt);
  }

  private ordered(): RuntimeNote[] {
    if (!this.sorted) {
      this.sorted = this.active.length ? [...this.active].sort((a, b) => a.beat - b.beat || a.id - b.id) : [];
    }
    return this.sorted;
  }

  private dropOlderThan(dropBefore: number) {
    const kept: RuntimeNote[] = [];
    let min = Infinity;
    for (const note of this.active) {
      if (note.beat < dropBefore) continue;
      kept.push(note);
      if (note.beat < min) min = note.beat;
    }
    this.active = kept;
    this.minBeat = min;
    this.sorted = null;
  }
}

function autoHandKey(bar: number, t: number, piece: PieceId): string {
  return `${bar}:${Math.round(t * 96)}:${piece}`;
}
