import type { SessionSummary } from "../judge/scoring";
import type { StickingOrigin } from "../notation/sticking";
import { LANE_ORDER } from "../render/laneLayout";
import type { Hand, PieceId } from "../types/score";
import type { WaitPassage, WaitPassageNote } from "./waitPassage";

export type WaitDifficulty = "beginner" | "intermediate" | "full";
export type WaitChordMode = "free" | "together";
export type WaitStatus = "ready" | "playing" | "waiting";

export const WAIT_DIFFICULTY_IDS: readonly WaitDifficulty[] = ["beginner", "intermediate", "full"];
export const WAIT_DIFFICULTY_LABEL: Record<WaitDifficulty, string> = {
  beginner: "Iniciante",
  intermediate: "Intermediário",
  full: "Completo",
};

export const WAIT_CHORD_MODE_IDS: readonly WaitChordMode[] = ["free", "together"];
export const WAIT_CHORD_MODE_LABEL: Record<WaitChordMode, string> = {
  free: "Livre",
  together: "Junto",
};

export type WaitStepNote = {
  piece: PieceId;
  vel: number;
  /** True when the note passes both difficulty and enabled-piece filters. */
  required: boolean;
  /** True when the piece itself is enabled by the user (even if filtered by difficulty). */
  pieceEnabled: boolean;
  /** True when included by the active difficulty filter. */
  inDifficulty: boolean;
  hand?: Hand;
  graceHand?: Hand;
  stickingOrigin?: StickingOrigin;
};

export type WaitStep = {
  id: number;
  page: number;
  /** Passage-relative beat. */
  absBeat: number;
  /** Beat relative to the start of its page (0 .. page.totalBeats). */
  pageBeat: number;
  /** Deduplicated pieces required to pass this column. */
  required: readonly PieceId[];
  /** All notes at this musical instant (required + dimmed). */
  notes: readonly WaitStepNote[];
};

export type WaitPage = {
  index: number;
  /** 0-based passage bar where this page starts. */
  startBar: number;
  barCount: number;
  /** Passage-relative start beat. */
  startBeat: number;
  totalBeats: number;
  steps: readonly WaitStep[];
};

export type WaitEngineOptions = {
  barsPerPage?: number;
  bpm?: number;
  difficulty?: WaitDifficulty;
  chordMode?: WaitChordMode;
  enabledPieces?: ReadonlySet<PieceId>;
  metronome?: boolean;
  /** Maximum seconds ahead of a column where an early hit pre-satisfies that step. */
  earlyHitWindowSec?: number;
  /** Maximum spread (seconds) between pieces of a chord in "together" mode. */
  togetherWindowSec?: number;
  /** Minimum MIDI velocity accepted (filters ultra-low electrical noise). */
  minVelocity?: number;
};

export type WaitMetronomeClick = {
  whenSec: number;
  accent: boolean;
  beat: number;
};

export type WaitHitResult = {
  accepted: boolean;
  matchedStepId: number | null;
  releasedWait: boolean;
  completedStep: boolean;
};

export type WaitPassReport = {
  passNumber: number;
  bpm: number;
  totalSteps: number;
  fluentSteps: number;
  waitedSteps: number;
  wrongHits: number;
  accuracy: number;
};

export type WaitSnapshot = {
  status: WaitStatus;
  pageIndex: number;
  pageCount: number;
  playheadBeat: number;
  bpm: number;
  difficulty: WaitDifficulty;
  chordMode: WaitChordMode;
  metronome: boolean;
  waitingStepId: number | null;
  pendingPieces: readonly PieceId[];
  satisfiedPieces: readonly PieceId[];
  completedStepIds: ReadonlySet<number>;
  completedPasses: number;
  lastPassReport: WaitPassReport | null;
  revision: number;
};

/** Pure accuracy formula for one completed Wait Mode pass (fluent = 100%, waited = 85%, wrong hits soften score). */
export function computeWaitPassAccuracy(input: {
  totalSteps: number;
  fluentSteps: number;
  waitedSteps: number;
  wrongHits: number;
}): number {
  const total = Math.max(1, input.totalSteps);
  const numerator = input.fluentSteps + input.waitedSteps * 0.85;
  const denominator = total + Math.max(0, input.wrongHits) * 0.5;
  return Math.max(0, Math.min(100, Math.round((numerator / denominator) * 100)));
}

/** Converts a completed WaitMode pass into a canonical SessionSummary for Learn & Drills persistence. */
export function waitPassToSessionSummary(report: WaitPassReport): SessionSummary {
  return {
    score: report.fluentSteps * 100 + report.waitedSteps * 70,
    accuracy: report.accuracy,
    perfect: report.fluentSteps,
    good: report.waitedSteps,
    miss: report.wrongHits,
    maxCombo: report.totalSteps,
    averageMs: 0,
    tendency: "no tempo",
  };
}

const CHORD_GROUP_EPS_BEATS = 0.04;
const EIGHTH_GRID_EPS = 0.06;
const BEGINNER_PIECES = new Set<PieceId>(["kick", "snare", "hihat_closed", "hihat_open", "ride"]);
const DEFAULT_BARS_PER_PAGE = 2;
const DEFAULT_EARLY_HIT_SEC = 0.14;
const DEFAULT_TOGETHER_WINDOW_SEC = 0.16;
const DEFAULT_MIN_VELOCITY = 12;

function isNearMultiple(value: number, divisionsPerBeat: number): boolean {
  const scaled = value * divisionsPerBeat;
  return Math.abs(scaled - Math.round(scaled)) <= EIGHTH_GRID_EPS * divisionsPerBeat;
}

/** Pure difficulty predicate with graceful fallback so a passage never becomes completely empty. */
export function filterNotesByDifficulty(
  notes: readonly WaitPassageNote[],
  difficulty: WaitDifficulty,
): ReadonlySet<WaitPassageNote> {
  if (difficulty === "full" || notes.length === 0) return new Set(notes);

  if (difficulty === "beginner") {
    const core = notes.filter((n) => BEGINNER_PIECES.has(n.piece) && isNearMultiple(n.beatInBar, 2));
    if (core.length > 0) return new Set(core);
    const eighths = notes.filter((n) => isNearMultiple(n.beatInBar, 2));
    return new Set(eighths.length > 0 ? eighths : notes);
  }

  // Intermediate: keeps groove + fills across kit pieces, drops very soft ghost notes (<45)
  // and hi-hat pedal chicks / sub-sixteenth ornamental flams.
  const mid = notes.filter((n) => {
    if (n.piece === "hihat_pedal") return false;
    if (n.vel < 45) return false;
    return isNearMultiple(n.beatInBar, 4);
  });
  return new Set(mid.length > 0 ? mid : notes);
}

/**
 * Pure, decoupled Wait Mode engine driven externally by AudioContext.currentTime.
 * Contains zero DOM, Canvas, Date.now(), or setInterval dependencies.
 */
export class WaitModeEngine {
  readonly passage: WaitPassage;
  readonly barsPerPage: number;
  readonly piecesInPassage: readonly PieceId[];

  private _bpm: number;
  private _difficulty: WaitDifficulty;
  private _chordMode: WaitChordMode;
  private _enabledPieces: Set<PieceId>;
  private _metronome: boolean;
  private readonly earlyHitWindowSec: number;
  private readonly togetherWindowSec: number;
  private readonly minVelocity: number;

  private _pages: WaitPage[] = [];
  private _status: WaitStatus = "ready";
  private _pageIndex = 0;
  private _playheadBeat = 0;
  private _lastTickSec: number | null = null;
  private _waitingStepId: number | null = null;
  private _completedSteps = new Set<number>();
  /** Partial progress per step: piece -> audio time (sec) of most recent matching hit. */
  private _stepHits = new Map<number, Map<PieceId, number>>();
  /** Next integer beat to emit on the current page for the Web Audio metronome lookahead. */
  private _nextMetroBeat = 0;
  private _revision = 1;
  private _waitedSteps = new Set<number>();
  private _passCompletedSteps = 0;
  private _passWrongHits = 0;
  private _completedPasses = 0;
  private _lastPassReport: WaitPassReport | null = null;

  constructor(passage: WaitPassage, options: WaitEngineOptions = {}) {
    this.passage = passage;
    this.barsPerPage = Math.max(1, Math.round(options.barsPerPage ?? DEFAULT_BARS_PER_PAGE));
    this._bpm = clampWaitBpm(options.bpm ?? passage.bpm);
    this._difficulty = options.difficulty ?? "full";
    this._chordMode = options.chordMode ?? "free";
    this._metronome = options.metronome ?? false;
    this.earlyHitWindowSec = options.earlyHitWindowSec ?? DEFAULT_EARLY_HIT_SEC;
    this.togetherWindowSec = options.togetherWindowSec ?? DEFAULT_TOGETHER_WINDOW_SEC;
    this.minVelocity = options.minVelocity ?? DEFAULT_MIN_VELOCITY;

    const used = new Set<PieceId>();
    for (const note of passage.notes) used.add(note.piece);
    const orderedUsed = LANE_ORDER.filter((id) => used.has(id));
    this.piecesInPassage = orderedUsed.length > 0 ? orderedUsed : ["kick", "snare", "hihat_closed"];
    this._enabledPieces = options.enabledPieces
      ? new Set(options.enabledPieces)
      : new Set(LANE_ORDER);

    this.rebuildPages();
  }

  get pages(): readonly WaitPage[] {
    return this._pages;
  }

  get currentPage(): WaitPage {
    return this._pages[this._pageIndex] ?? this._pages[0];
  }

  get status(): WaitStatus {
    return this._status;
  }

  get pageIndex(): number {
    return this._pageIndex;
  }

  get playheadBeat(): number {
    return this._playheadBeat;
  }

  get bpm(): number {
    return this._bpm;
  }

  get difficulty(): WaitDifficulty {
    return this._difficulty;
  }

  get chordMode(): WaitChordMode {
    return this._chordMode;
  }

  get metronome(): boolean {
    return this._metronome;
  }

  get waitingStepId(): number | null {
    return this._waitingStepId;
  }

  isPieceEnabled(piece: PieceId): boolean {
    return this._enabledPieces.has(piece);
  }

  /** Start or resume playback anchored at `nowSec` (`AudioContext.currentTime`). */
  play(nowSec: number) {
    if (this._status === "playing") return;
    if (this._status === "waiting") {
      this._lastTickSec = nowSec;
      return;
    }
    this._status = "playing";
    this._lastTickSec = nowSec;
    this._nextMetroBeat = Math.ceil(this._playheadBeat - 1e-6);
    this.bump();
  }

  /** Pause playback in place. */
  pause() {
    if (this._status === "ready") return;
    this._status = "ready";
    this._lastTickSec = null;
    this.bump();
  }

  /** Restart from page 0, beat 0. If `keepPlaying` is true, stays running from `nowSec`. */
  restart(nowSec?: number, keepPlaying = false) {
    this._pageIndex = 0;
    this._playheadBeat = 0;
    this._waitingStepId = null;
    this._completedSteps.clear();
    this._stepHits.clear();
    this._waitedSteps.clear();
    this._passCompletedSteps = 0;
    this._passWrongHits = 0;
    this._nextMetroBeat = 0;
    if (keepPlaying && nowSec != null) {
      this._status = "playing";
      this._lastTickSec = nowSec;
    } else {
      this._status = "ready";
      this._lastTickSec = null;
    }
    this.bump();
  }

  /** Jump directly to a specific page (0-based). */
  goToPage(index: number, nowSec?: number) {
    const clamped = Math.max(0, Math.min(this._pages.length - 1, Math.floor(index)));
    const wasActive = this._status === "playing" || this._status === "waiting";
    this._pageIndex = clamped;
    this._playheadBeat = 0;
    this._waitingStepId = null;
    this._completedSteps.clear();
    this._stepHits.clear();
    this._waitedSteps.clear();
    this._passCompletedSteps = 0;
    this._passWrongHits = 0;
    this._nextMetroBeat = 0;
    if (wasActive && nowSec != null) {
      this._status = "playing";
      this._lastTickSec = nowSec;
    } else {
      this._status = "ready";
      this._lastTickSec = null;
    }
    this.bump();
  }

  setBpm(nextBpm: number, nowSec?: number) {
    const clamped = clampWaitBpm(nextBpm);
    if (clamped === this._bpm) return;
    if (this._status === "playing" && nowSec != null) {
      this.advance(nowSec);
    }
    this._bpm = clamped;
    this.bump();
  }

  setMetronome(on: boolean) {
    if (this._metronome === on) return;
    this._metronome = on;
    if (on) this._nextMetroBeat = Math.ceil(this._playheadBeat - 1e-6);
    this.bump();
  }

  setDifficulty(next: WaitDifficulty, nowSec?: number) {
    if (this._difficulty === next) return;
    this._difficulty = next;
    this.rebuildPages();
    this.reconcileWaitState(nowSec);
    this.bump();
  }

  setChordMode(next: WaitChordMode, nowSec?: number) {
    if (this._chordMode === next) return;
    this._chordMode = next;
    if (next === "together" && nowSec != null) {
      this.pruneExpiredTogetherHits(nowSec);
    }
    this.reconcileWaitState(nowSec);
    this.bump();
  }

  setPieceEnabled(piece: PieceId, enabled: boolean, nowSec?: number) {
    const had = this._enabledPieces.has(piece);
    if (had === enabled) return;
    if (enabled) this._enabledPieces.add(piece);
    else this._enabledPieces.delete(piece);
    this.rebuildPages();
    this.reconcileWaitState(nowSec);
    this.bump();
  }

  /**
   * Advance the playhead using `AudioContext.currentTime`.
   * Returns true if discrete UI state (status/page/wait step) changed.
   */
  advance(nowSec: number): boolean {
    if (this._status === "waiting") {
      if (this._chordMode === "together" && this._waitingStepId != null) {
        if (this.pruneStepHits(this._waitingStepId, nowSec)) {
          this.bump();
          return true;
        }
      }
      return false;
    }
    if (this._status !== "playing") return false;

    if (this._lastTickSec == null) {
      this._lastTickSec = nowSec;
      return false;
    }
    const dt = Math.max(0, nowSec - this._lastTickSec);
    this._lastTickSec = nowSec;
    if (dt === 0) return false;

    const beatsPerSec = this._bpm / 60;
    const prevBeat = this._playheadBeat;
    const targetBeat = prevBeat + dt * beatsPerSec;
    const page = this.currentPage;

    // Check if any required uncompleted step lies at or before targetBeat.
    for (const step of page.steps) {
      if (step.required.length === 0) continue;
      if (this._completedSteps.has(step.id)) continue;
      if (step.pageBeat < prevBeat - 1e-4) continue;
      if (step.pageBeat <= targetBeat + 1e-6) {
        if (this.isStepSatisfied(step, nowSec)) {
          this._completedSteps.add(step.id);
          this._passCompletedSteps += 1;
          this._stepHits.delete(step.id);
          this.bump();
          continue;
        }
        // Freeze playhead precisely on this step until the required piece(s) are played.
        this._playheadBeat = step.pageBeat;
        this._status = "waiting";
        this._waitingStepId = step.id;
        this._waitedSteps.add(step.id);
        this.bump();
        return true;
      }
    }

    if (targetBeat >= page.totalBeats) {
      const wrappedFullPassage = this._pageIndex === this._pages.length - 1;
      if (wrappedFullPassage && this._passCompletedSteps > 0) {
        const totalSteps = this._passCompletedSteps;
        const waitedSteps = Math.min(totalSteps, this._waitedSteps.size);
        const fluentSteps = Math.max(0, totalSteps - waitedSteps);
        const wrongHits = this._passWrongHits;
        this._completedPasses += 1;
        this._lastPassReport = {
          passNumber: this._completedPasses,
          bpm: this._bpm,
          totalSteps,
          fluentSteps,
          waitedSteps,
          wrongHits,
          accuracy: computeWaitPassAccuracy({ totalSteps, fluentSteps, waitedSteps, wrongHits }),
        };
      }
      if (wrappedFullPassage) {
        this._waitedSteps.clear();
        this._passCompletedSteps = 0;
        this._passWrongHits = 0;
      }

      const nextPageIndex = (this._pageIndex + 1) % this._pages.length;
      const overshootBeats = targetBeat - page.totalBeats;
      this._pageIndex = nextPageIndex;
      this._completedSteps.clear();
      this._stepHits.clear();
      this._waitingStepId = null;
      const nextPage = this.currentPage;
      this._playheadBeat = Math.min(overshootBeats, Math.max(0, nextPage.totalBeats - 1e-4));
      this._nextMetroBeat = Math.ceil(this._playheadBeat - 1e-6);

      // Immediately check beat-0 step on the new page so we never skip a downbeat note.
      for (const step of nextPage.steps) {
        if (step.required.length === 0) continue;
        if (step.pageBeat <= this._playheadBeat + 1e-6) {
          this._playheadBeat = step.pageBeat;
          this._status = "waiting";
          this._waitingStepId = step.id;
          this._waitedSteps.add(step.id);
          break;
        }
      }
      this.bump();
      return true;
    }

    this._playheadBeat = targetBeat;
    return false;
  }

  /**
   * Process an incoming drum hit (MIDI, keyboard, gamepad, or piece gutter tap).
   * Evaluates against the currently awaited column or the next upcoming column within earlyHitWindowSec.
   */
  registerHit(piece: PieceId, velocity: number, nowSec: number): WaitHitResult {
    if (velocity < this.minVelocity) {
      return { accepted: false, matchedStepId: null, releasedWait: false, completedStep: false };
    }

    const step = this.targetStepForHit(nowSec);
    if (!step) {
      return { accepted: true, matchedStepId: null, releasedWait: false, completedStep: false };
    }
    if (!step.required.includes(piece)) {
      if (this._status === "playing" || this._status === "waiting") {
        this._passWrongHits += 1;
      }
      return { accepted: true, matchedStepId: null, releasedWait: false, completedStep: false };
    }

    let hitMap = this._stepHits.get(step.id);
    if (!hitMap) {
      hitMap = new Map<PieceId, number>();
      this._stepHits.set(step.id, hitMap);
    }
    if (this._chordMode === "together") {
      this.pruneHitMap(hitMap, nowSec);
    }
    hitMap.set(piece, nowSec);

    const complete = this.isStepSatisfied(step, nowSec);
    let releasedWait = false;
    if (complete) {
      this._completedSteps.add(step.id);
      this._passCompletedSteps += 1;
      this._stepHits.delete(step.id);
      if (this._status === "waiting" && this._waitingStepId === step.id) {
        this._status = "playing";
        this._waitingStepId = null;
        this._lastTickSec = nowSec;
        this._nextMetroBeat = Math.floor(this._playheadBeat) + 1;
        releasedWait = true;
      }
    }

    this.bump();
    return {
      accepted: true,
      matchedStepId: step.id,
      releasedWait,
      completedStep: complete,
    };
  }

  /**
   * Collect upcoming Web Audio metronome clicks inside `[nowSec, nowSec + lookaheadSec]`.
   * Automatically yields zero clicks while frozen in "waiting" or "ready" state.
   */
  collectMetronomeClicks(nowSec: number, lookaheadSec: number): WaitMetronomeClick[] {
    if (!this._metronome || this._status !== "playing") return [];
    const page = this.currentPage;
    const secPerBeat = 60 / this._bpm;
    const clicks: WaitMetronomeClick[] = [];
    const baseBeat = this._playheadBeat;
    const horizonBeat = baseBeat + lookaheadSec / secPerBeat;

    // Do not schedule clicks past an upcoming uncompleted step that could freeze the playhead.
    let stopBeat = page.totalBeats;
    for (const step of page.steps) {
      if (step.required.length === 0 || this._completedSteps.has(step.id)) continue;
      if (step.pageBeat >= baseBeat - 1e-4 && step.pageBeat < stopBeat) {
        stopBeat = step.pageBeat;
        break;
      }
    }

    let guard = 0;
    while (this._nextMetroBeat <= horizonBeat && this._nextMetroBeat < page.totalBeats && guard < 16) {
      guard += 1;
      if (this._nextMetroBeat > stopBeat + 1e-4) break;
      const deltaBeats = this._nextMetroBeat - baseBeat;
      const whenSec = Math.max(nowSec, nowSec + deltaBeats * secPerBeat);
      const accent = this._nextMetroBeat % this.passage.beatsPerBar === 0;
      clicks.push({ whenSec, accent, beat: this._nextMetroBeat });
      this._nextMetroBeat += 1;
    }

    return clicks;
  }

  /** Snapshot for React UI updates (only needs to be pushed when `revision` changes). */
  snapshot(): WaitSnapshot {
    const waitingStep = this.findStepById(this._waitingStepId);
    const hitMap = waitingStep ? this._stepHits.get(waitingStep.id) : undefined;
    const satisfiedPieces: PieceId[] = [];
    const pendingPieces: PieceId[] = [];
    if (waitingStep) {
      for (const piece of waitingStep.required) {
        if (hitMap?.has(piece)) satisfiedPieces.push(piece);
        else pendingPieces.push(piece);
      }
    }
    return {
      status: this._status,
      pageIndex: this._pageIndex,
      pageCount: this._pages.length,
      playheadBeat: this._playheadBeat,
      bpm: this._bpm,
      difficulty: this._difficulty,
      chordMode: this._chordMode,
      metronome: this._metronome,
      waitingStepId: this._waitingStepId,
      pendingPieces,
      satisfiedPieces,
      completedStepIds: new Set(this._completedSteps),
      completedPasses: this._completedPasses,
      lastPassReport: this._lastPassReport,
      revision: this._revision,
    };
  }

  /** Satisfied pieces currently highlighted on a specific step (for UI rendering). */
  satisfiedForStep(stepId: number): ReadonlySet<PieceId> {
    const map = this._stepHits.get(stepId);
    if (!map || map.size === 0) return EMPTY_PIECE_SET;
    return new Set(map.keys());
  }

  private targetStepForHit(nowSec: number): WaitStep | null {
    if (this._status === "waiting" && this._waitingStepId != null) {
      return this.findStepById(this._waitingStepId);
    }
    if (this._status !== "playing") return null;

    const page = this.currentPage;
    const earlyBeats = (this._bpm / 60) * this.earlyHitWindowSec;
    for (const step of page.steps) {
      if (step.required.length === 0 || this._completedSteps.has(step.id)) continue;
      const delta = step.pageBeat - this._playheadBeat;
      if (delta >= -0.05 && delta <= earlyBeats) {
        if (this._chordMode === "together") this.pruneStepHits(step.id, nowSec);
        return step;
      }
      if (delta > earlyBeats) break;
    }
    return null;
  }

  private isStepSatisfied(step: WaitStep, nowSec: number): boolean {
    if (step.required.length === 0) return true;
    const hitMap = this._stepHits.get(step.id);
    if (!hitMap) return false;
    if (this._chordMode === "together") {
      this.pruneHitMap(hitMap, nowSec);
    }
    for (const piece of step.required) {
      if (!hitMap.has(piece)) return false;
    }
    return true;
  }

  private pruneExpiredTogetherHits(nowSec: number) {
    for (const [stepId, map] of this._stepHits) {
      this.pruneHitMap(map, nowSec);
      if (map.size === 0) this._stepHits.delete(stepId);
    }
  }

  private pruneStepHits(stepId: number, nowSec: number): boolean {
    const map = this._stepHits.get(stepId);
    if (!map) return false;
    const before = map.size;
    this.pruneHitMap(map, nowSec);
    if (map.size === 0) this._stepHits.delete(stepId);
    return map.size !== before;
  }

  private pruneHitMap(map: Map<PieceId, number>, nowSec: number) {
    const cutoff = nowSec - this.togetherWindowSec;
    for (const [piece, hitAt] of map) {
      if (hitAt < cutoff) map.delete(piece);
    }
  }

  private reconcileWaitState(nowSec?: number) {
    if (this._status !== "waiting" || this._waitingStepId == null) return;
    const step = this.findStepById(this._waitingStepId);
    const t = nowSec ?? this._lastTickSec ?? 0;
    if (!step || step.required.length === 0 || this.isStepSatisfied(step, t)) {
      if (step) {
        this._completedSteps.add(step.id);
        this._stepHits.delete(step.id);
      }
      this._status = "playing";
      this._waitingStepId = null;
      this._lastTickSec = nowSec ?? this._lastTickSec;
      this._nextMetroBeat = Math.floor(this._playheadBeat) + 1;
    }
  }

  private findStepById(id: number | null): WaitStep | null {
    if (id == null) return null;
    for (const step of this.currentPage.steps) {
      if (step.id === id) return step;
    }
    return null;
  }

  private rebuildPages() {
    const allowedByDifficulty = filterNotesByDifficulty(this.passage.notes, this._difficulty);
    const beatsPerBar = this.passage.beatsPerBar;
    const totalBars = Math.max(1, this.passage.barCount);
    const pageCount = Math.max(1, Math.ceil(totalBars / this.barsPerPage));

    const pages: WaitPage[] = [];
    let nextStepId = 1;

    for (let pageIdx = 0; pageIdx < pageCount; pageIdx++) {
      const startBar = pageIdx * this.barsPerPage;
      const barCount = Math.min(this.barsPerPage, totalBars - startBar);
      const startBeat = startBar * beatsPerBar;
      const endBeat = (startBar + barCount) * beatsPerBar;
      const totalBeats = barCount * beatsPerBar;

      const pageNotes = this.passage.notes.filter(
        (n) => n.absBeat >= startBeat - 1e-6 && n.absBeat < endBeat - 1e-6,
      );

      const steps: WaitStep[] = [];
      let groupStart = 0;
      while (groupStart < pageNotes.length) {
        const anchorBeat = pageNotes[groupStart].absBeat;
        const grouped: WaitPassageNote[] = [pageNotes[groupStart]];
        let cursor = groupStart + 1;
        while (cursor < pageNotes.length && pageNotes[cursor].absBeat - anchorBeat <= CHORD_GROUP_EPS_BEATS) {
          grouped.push(pageNotes[cursor]);
          cursor += 1;
        }
        groupStart = cursor;

        const byPiece = new Map<PieceId, WaitStepNote>();
        for (const note of grouped) {
          const pieceEnabled = this._enabledPieces.has(note.piece);
          const inDifficulty = allowedByDifficulty.has(note);
          const required = pieceEnabled && inDifficulty;
          const existing = byPiece.get(note.piece);
          if (!existing || note.vel > existing.vel || (required && !existing.required)) {
            byPiece.set(note.piece, {
              piece: note.piece,
              vel: note.vel,
              required,
              pieceEnabled,
              inDifficulty,
              hand: note.hand ?? existing?.hand,
              graceHand: note.graceHand ?? existing?.graceHand,
              stickingOrigin: note.stickingOrigin ?? existing?.stickingOrigin,
            });
          }
        }

        const stepNotes = LANE_ORDER.filter((id) => byPiece.has(id)).map((id) => byPiece.get(id)!);
        const required = stepNotes.filter((n) => n.required).map((n) => n.piece);
        steps.push({
          id: nextStepId++,
          page: pageIdx,
          absBeat: anchorBeat,
          pageBeat: Math.max(0, anchorBeat - startBeat),
          required,
          notes: stepNotes,
        });
      }

      pages.push({
        index: pageIdx,
        startBar,
        barCount,
        startBeat,
        totalBeats,
        steps,
      });
    }

    this._pages = pages;
    if (this._pageIndex >= pages.length) this._pageIndex = 0;
  }

  private bump() {
    this._revision += 1;
  }
}

const EMPTY_PIECE_SET: ReadonlySet<PieceId> = new Set();

export function clampWaitBpm(value: number): number {
  if (!Number.isFinite(value)) return 120;
  return Math.max(20, Math.min(300, Math.round(value)));
}
