import type { AudioClock } from "../audio/AudioClock";
import type { Synth } from "../audio/Synth";
import { inferAutoSticking, isFootPiece } from "../notation/sticking";
import { LOOKAHEAD_S, MIN_FUTURE_BARS } from "../pieces/mapping";
import type { Hand, Note, PieceId, RuntimeNote, Score, Section } from "../types/score";
import { chordUnhitAt, closestUnhit, closestUnhitAny, collectOverdue, indexNotesByBar } from "./noteLookup";

/** Infinite pattern instantiation — always keep ≥6 future bars queued. */
export class ScoreLoop {
  score: Score | null = null;
  /** Presets repeat. An imported chart plays through once. */
  once = false;
  patternBars = 1;
  active: RuntimeNote[] = [];
  private _uid = 1;
  private _genThroughBar = -1;
  private byBar = new Map<number, Note[]>();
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
    this.patternBars = Math.max(
      1,
      score.sections.reduce((m, s) => Math.max(m, s.startBar + s.barCount), 1),
    );
    this.byBar = indexNotesByBar(score.notes);
    this.autoHandLookup = null;
    this.piecesInChart = new Set(score.notes.map((n) => n.piece));
    this.resetQueue();
  }

  /** Lazily computes heuristic auto-sticking for the loaded score without interrupting playback. */
  setAutoSticking(enabled: boolean) {
    this.autoStickingEnabled = enabled;
    if (!enabled || !this.score) return;
    this.ensureAutoHandLookup();
    if (!this.autoHandLookup) return;
    for (const note of this.active) {
      if (note.hand || note.autoHand || isFootPiece(note.piece)) continue;
      const localBar = this.once
        ? note.absBar
        : ((note.absBar % this.patternBars) + this.patternBars) % this.patternBars;
      const hit = this.autoHandLookup.get(autoHandKey(localBar, note.t, note.piece));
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

  /** True if the loaded score contains at least one note for `pieceId`. O(1) lookup. */
  hasPiece(pieceId: PieceId): boolean {
    return this.piecesInChart.has(pieceId);
  }

  resetQueue(fromBar = 0) {
    this.active = [];
    this.sorted = null;
    this.minBeat = Infinity;
    this._genThroughBar = Math.max(-1, Math.floor(fromBar) - 1);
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

  notesForLocalBar(localBar: number): readonly Note[] {
    return this.byBar.get(localBar) ?? [];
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
    if (this.minBeat < dropBefore) this.dropOlderThan(dropBefore);
  }

  /** Chart notes heard as MIDI when the mp3 cannot be used. */
  autoVoice = false;
  /** When set, only these pieces make a chart sound. */
  voiced: ReadonlySet<string> | null = null;

  scheduleGuideWindow() {
    if ((!this.clock.guide && !this.autoVoice) || !this.clock.playing || this.clock.paused) return;
    const now = this.clock.now();
    const horizon = now + LOOKAHEAD_S + 0.02;
    for (const note of this.active) {
      if (note._guided || note.hit) continue;
      if (this.voiced && !this.voiced.has(note.piece)) continue;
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
