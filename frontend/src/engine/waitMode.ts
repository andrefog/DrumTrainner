import {
  classifyHitDelta,
  DEFAULT_HIT_WINDOW_PRESET,
  getHitWindows,
  type HitWindowPresetId,
} from "../judge/hitWindows";
import { tendencyLabel, type SessionSummary } from "../judge/scoring";
import { accuracyOf, isPlatinumAccuracy, starsFor } from "../learn/stars";
import type { StarRating } from "../learn/types";
import type { StickingOrigin } from "../notation/sticking";
import { LANE_ORDER } from "../render/laneLayout";
import type { Hand, Judgment, PieceId } from "../types/score";
import type { WaitPassage, WaitPassageNote } from "./waitPassage";

export type WaitDifficulty = "beginner" | "intermediate" | "full";
/**
 * Training playback mode:
 * - "together" ("Junto"): pauses at the Hit Line when a note is not yet played, while keeping the
 *   real delay clock running (waiting beyond the Ruim window counts as Errou), then resets the
 *   temporal anchor on hit so the next note arrives after the exact original musical interval.
 * - "free" ("Livre"): continuous flow without pausing; unhit notes past the Ruim window mark Errou
 *   and playback continues uninterrupted.
 */
export type WaitChordMode = "free" | "together";
export type WaitStatus = "ready" | "playing" | "waiting";

export const WAIT_DIFFICULTY_IDS: readonly WaitDifficulty[] = ["beginner", "intermediate", "full"];
export const WAIT_DIFFICULTY_LABEL: Record<WaitDifficulty, string> = {
  beginner: "Iniciante",
  intermediate: "Intermediário",
  full: "Completo",
};

export const WAIT_CHORD_MODE_IDS: readonly WaitChordMode[] = ["together", "free"];
export const WAIT_CHORD_MODE_LABEL: Record<WaitChordMode, string> = {
  together: "Junto",
  free: "Livre",
};
export const WAIT_CHORD_MODE_HINT: Record<WaitChordMode, string> = {
  together: "Espera na linha de batida com relógio de atraso real",
  free: "Fluxo contínuo sem pausar nas notas",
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
  /** Passage-relative beat inside one loop cycle (`0 .. passageTotalBeats`). */
  absBeat: number;
  /** Beat relative to the start of its page (`0 .. page.totalBeats`). */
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
  hitWindowPreset?: HitWindowPresetId;
  enabledPieces?: ReadonlySet<PieceId>;
  metronome?: boolean;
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
  matchedInstanceId: string | null;
  matchedCycle: number | null;
  releasedWait: boolean;
  completedStep: boolean;
  judgment: Judgment | null;
  deltaMs: number | null;
};

export type WaitPassReport = {
  passNumber: number;
  cycle: number;
  mode: WaitChordMode;
  bpm: number;
  totalSteps: number;
  perfect: number;
  good: number;
  poor: number;
  miss: number;
  fluentSteps: number;
  waitedSteps: number;
  wrongHits: number;
  accuracy: number;
  stars: StarRating;
  platinum: boolean;
  averageMs: number;
};

export type WaitSnapshot = {
  status: WaitStatus;
  pageIndex: number;
  pageCount: number;
  playheadBeat: number;
  /** Monotonic beat across all loop cycles (never resets on wrap). */
  continuousBeat: number;
  /** Active 0-based loop cycle index derived from `continuousBeat`. */
  cycleIndex: number;
  bpm: number;
  difficulty: WaitDifficulty;
  chordMode: WaitChordMode;
  hitWindowPreset: HitWindowPresetId;
  metronome: boolean;
  waitingStepId: number | null;
  pendingPieces: readonly PieceId[];
  satisfiedPieces: readonly PieceId[];
  completedStepIds: ReadonlySet<number>;
  missedStepIds: ReadonlySet<number>;
  stepJudgments: ReadonlyMap<number, Judgment>;
  lastJudgment: Judgment | null;
  lastDeltaMs: number;
  judgmentSeq: number;
  completedPasses: number;
  lastPassReport: WaitPassReport | null;
  revision: number;
};

/**
 * Pure training pass hit-rate accuracy (0–100):
 * Perfeito, Bom, and Ruim count as hits; Errou counts as a miss.
 */
export function computeWaitPassAccuracy(input: {
  perfect: number;
  good: number;
  poor?: number;
  miss: number;
}): number {
  return accuracyOf({
    perfect: input.perfect,
    good: input.good,
    poor: input.poor ?? 0,
    miss: input.miss,
  });
}

/** Converts a completed WaitMode pass into a canonical SessionSummary for Learn & Drills persistence. */
export function waitPassToSessionSummary(report: WaitPassReport): SessionSummary {
  const hits = report.perfect + report.good + report.poor;
  return {
    score: report.perfect * 100 + report.good * 50 + report.poor * 25,
    accuracy: report.accuracy,
    perfect: report.perfect,
    good: report.good,
    poor: report.poor,
    miss: report.miss,
    maxCombo: hits,
    averageMs: report.averageMs,
    tendency: tendencyLabel(report.averageMs),
  };
}

const CHORD_GROUP_EPS_BEATS = 0.04;
const EIGHTH_GRID_EPS = 0.06;
const BEGINNER_PIECES = new Set<PieceId>(["kick", "snare", "hihat_closed", "hihat_open", "ride"]);
const DEFAULT_BARS_PER_PAGE = 2;
const DEFAULT_TOGETHER_WINDOW_SEC = 0.16;
const DEFAULT_MIN_VELOCITY = 12;

type PartialPieceHit = {
  timeSec: number;
  deltaMs: number;
};

type WaitStepInstance = {
  readonly instanceId: string;
  readonly cycle: number;
  readonly step: WaitStep;
  /** Unrolled continuous beat: `cycle * passageTotalBeats + step.absBeat`. */
  readonly absBeat: number;
  judged: boolean;
  judgment: Judgment | null;
  waited: boolean;
  partialHits: Map<PieceId, PartialPieceHit>;
};

type CycleStats = {
  perfect: number;
  good: number;
  poor: number;
  miss: number;
  waited: number;
  wrongHits: number;
  deltaSumMs: number;
  deltaCount: number;
  reported: boolean;
};

function emptyCycleStats(): CycleStats {
  return {
    perfect: 0,
    good: 0,
    poor: 0,
    miss: 0,
    waited: 0,
    wrongHits: 0,
    deltaSumMs: 0,
    deltaCount: 0,
    reported: false,
  };
}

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
 * Pure, decoupled training engine driven externally by AudioContext.currentTime.
 *
 * Uses a **continuous monotonic timeline** (`_continuousBeat`) with a 3-cycle sliding window
 * (`cycleIndex - 1`, `cycleIndex`, `cycleIndex + 1`) of materialized step instances so hits
 * arriving early, right on, or slightly late across a loop wrap are matched with zero blind spots.
 */
export class WaitModeEngine {
  readonly passage: WaitPassage;
  readonly barsPerPage: number;
  readonly piecesInPassage: readonly PieceId[];
  readonly passageTotalBeats: number;

  private _bpm: number;
  private _difficulty: WaitDifficulty;
  private _chordMode: WaitChordMode;
  private _hitWindowPreset: HitWindowPresetId;
  private _enabledPieces: Set<PieceId>;
  private _metronome: boolean;
  private readonly togetherWindowSec: number;
  private readonly minVelocity: number;

  private _pages: WaitPage[] = [];
  private _allSteps: WaitStep[] = [];
  private _status: WaitStatus = "ready";
  /** Monotonic beat advancing continuously across loop cycles (`0 -> loopLen -> 2*loopLen -> ...`). */
  private _continuousBeat = 0;
  private _lastTickSec: number | null = null;
  private _waitingInstanceId: string | null = null;
  /** Exact AudioContext time when the playhead reached the awaited instance's Hit Line in Junto mode. */
  private _waitingExpectedSec: number | null = null;

  /** Sliding window of materialized cycles: always keeps `[cycle - 1, cycle, cycle + 1]`. */
  private _cycles = new Map<number, WaitStepInstance[]>();
  private _instanceById = new Map<string, WaitStepInstance>();
  private _windowInstances: WaitStepInstance[] = [];
  private _windowCenterCycle = -1;
  private _cycleStats = new Map<number, CycleStats>();

  /** Monotonic integer beat for the Web Audio metronome lookahead (never resets on wrap). */
  private _nextMetroBeat = 0;
  private _revision = 1;

  // Live judgment feedback state
  private _lastJudgment: Judgment | null = null;
  private _lastDeltaMs = 0;
  private _judgmentSeq = 0;

  private _completedPasses = 0;
  private _lastPassReport: WaitPassReport | null = null;

  constructor(passage: WaitPassage, options: WaitEngineOptions = {}) {
    this.passage = passage;
    this.barsPerPage = Math.max(1, Math.round(options.barsPerPage ?? DEFAULT_BARS_PER_PAGE));
    this.passageTotalBeats = Math.max(1, passage.barCount) * Math.max(1, passage.beatsPerBar);
    this._bpm = clampWaitBpm(options.bpm ?? passage.bpm);
    this._difficulty = options.difficulty ?? "full";
    this._chordMode = options.chordMode ?? "together";
    this._hitWindowPreset = options.hitWindowPreset ?? DEFAULT_HIT_WINDOW_PRESET;
    this._metronome = options.metronome ?? false;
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

  get continuousBeat(): number {
    return this._continuousBeat;
  }

  get cycleIndex(): number {
    return this.cycleForBeat(this._continuousBeat);
  }

  get pageIndex(): number {
    return this.projectBeat(this._continuousBeat).pageIndex;
  }

  get currentPage(): WaitPage {
    return this._pages[this.pageIndex] ?? this._pages[0];
  }

  get status(): WaitStatus {
    return this._status;
  }

  get playheadBeat(): number {
    return this.projectBeat(this._continuousBeat).pageBeat;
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

  get hitWindowPreset(): HitWindowPresetId {
    return this._hitWindowPreset;
  }

  get metronome(): boolean {
    return this._metronome;
  }

  get waitingStepId(): number | null {
    const inst = this._waitingInstanceId ? this._instanceById.get(this._waitingInstanceId) : null;
    return inst ? inst.step.id : null;
  }

  /** Active cycle numbers currently held in the sliding window (for diagnostics & tests). */
  activeWindowCycles(): number[] {
    return [...this._cycles.keys()].sort((a, b) => a - b);
  }

  isPieceEnabled(piece: PieceId): boolean {
    return this._enabledPieces.has(piece);
  }

  setHitWindowPreset(preset: HitWindowPresetId) {
    if (this._hitWindowPreset === preset) return;
    this._hitWindowPreset = preset;
    this.bump();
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
    this._nextMetroBeat = Math.ceil(this._continuousBeat - 1e-6);
    this.ensureWindow(this.cycleIndex);
    this.bump();
  }

  /** Pause playback in place. */
  pause() {
    if (this._status === "ready") return;
    this._status = "ready";
    this._waitingInstanceId = null;
    this._waitingExpectedSec = null;
    this._lastTickSec = null;
    this.bump();
  }

  /** Restart from cycle 0, page 0, beat 0. If `keepPlaying` is true, stays running from `nowSec`. */
  restart(nowSec?: number, keepPlaying = false) {
    this._continuousBeat = 0;
    this._waitingInstanceId = null;
    this._waitingExpectedSec = null;
    this.resetWindowState();
    this._lastJudgment = null;
    this._lastDeltaMs = 0;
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

  /** Jump directly to a specific page (0-based) in a fresh cycle. */
  goToPage(index: number, nowSec?: number) {
    const clamped = Math.max(0, Math.min(this._pages.length - 1, Math.floor(index)));
    const wasActive = this._status === "playing" || this._status === "waiting";
    const targetPage = this._pages[clamped] ?? this._pages[0];
    this._continuousBeat = targetPage.startBeat;
    this._waitingInstanceId = null;
    this._waitingExpectedSec = null;
    this.resetWindowState();
    // Mark earlier steps on preceding pages of cycle 0 as skipped so they don't trigger overdue misses.
    const cycle0 = this._cycles.get(0);
    if (cycle0) {
      for (const inst of cycle0) {
        if (inst.absBeat < targetPage.startBeat - 1e-6) {
          inst.judged = true;
        }
      }
    }
    this._nextMetroBeat = Math.ceil(this._continuousBeat - 1e-6);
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
    if (on) this._nextMetroBeat = Math.ceil(this._continuousBeat - 1e-6);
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
      this.pruneAllTogetherHits(nowSec);
    }
    if (next === "free" && this._status === "waiting") {
      // Switching from Junto to Livre immediately releases any frozen wait state.
      this._status = "playing";
      this._waitingInstanceId = null;
      this._waitingExpectedSec = null;
      this._lastTickSec = nowSec ?? this._lastTickSec;
      this._nextMetroBeat = Math.floor(this._continuousBeat) + 1;
    } else {
      this.reconcileWaitState(nowSec);
    }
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
   * Advance the monotonic continuous timeline using `AudioContext.currentTime`.
   * Returns true if discrete UI state (status/page/cycle/wait/judgment) changed.
   */
  advance(nowSec: number): boolean {
    if (this._status === "waiting") {
      if (this._chordMode === "together" && this._waitingInstanceId != null) {
        const inst = this._instanceById.get(this._waitingInstanceId);
        if (inst && this.pruneInstanceHits(inst, nowSec)) {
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
    const prevTickSec = this._lastTickSec;
    const dt = Math.max(0, nowSec - prevTickSec);
    this._lastTickSec = nowSec;
    if (dt === 0) return false;

    const beatsPerSec = this._bpm / 60;
    const prevBeat = this._continuousBeat;
    const prevProj = this.projectBeat(prevBeat);
    const targetBeat = prevBeat + dt * beatsPerSec;
    const targetCycle = this.cycleForBeat(targetBeat);
    const windows = getHitWindows(this._hitWindowPreset);
    const poorSec = windows.poorMs / 1000;
    let changed = false;

    // Ensure sliding window covers cycles up through targetCycle + 1 (without prematurely pruning prevCycle - 1).
    this.materializeThrough(targetCycle + 1);

    if (this._chordMode === "together") {
      // JUNTO MODE: walk unrolled instances in continuous order, freezing seamlessly across wraps.
      for (const inst of this._windowInstances) {
        if (inst.step.required.length === 0 || inst.judged) continue;
        if (inst.absBeat < prevBeat - 1e-4) continue;
        if (inst.absBeat <= targetBeat + 1e-6) {
          const hitLineReachedSec = prevTickSec + Math.max(0, inst.absBeat - prevBeat) / beatsPerSec;
          if (this.isInstanceSatisfied(inst, hitLineReachedSec)) {
            const deltaMs = this.resolveInstanceDeltaMs(inst, 0);
            this.finalizeInstance(inst, classifyHitDelta(deltaMs, this._hitWindowPreset), deltaMs);
            changed = true;
            continue;
          }
          // Freeze playhead at this continuous beat while the real delay clock keeps running.
          this._continuousBeat = inst.absBeat;
          this._status = "waiting";
          this._waitingInstanceId = inst.instanceId;
          this._waitingExpectedSec = hitLineReachedSec;
          if (!inst.waited) {
            inst.waited = true;
            this.statsForCycle(inst.cycle).waited += 1;
          }
          this.maybeEmitCompletedCycles();
          this.ensureWindow(this.cycleForBeat(this._continuousBeat));
          this.bump();
          return true;
        }
        break;
      }
    } else {
      // LIVRE MODE: continuous flow; any unjudged instance past `poorMs` becomes `miss`.
      // Because `cycleIndex - 1` stays in the sliding window, a note right before a loop wrap
      // remains hittable for its full `poorMs` late window even after the playhead enters `cycleIndex`!
      for (const inst of this._windowInstances) {
        if (inst.step.required.length === 0 || inst.judged) continue;
        const lateSec = (targetBeat - inst.absBeat) / beatsPerSec;
        if (lateSec > poorSec) {
          this.finalizeInstance(inst, "miss", lateSec * 1000);
          changed = true;
        }
      }
    }

    this._continuousBeat = targetBeat;

    const nextProj = this.projectBeat(this._continuousBeat);
    if (nextProj.cycle !== prevProj.cycle || nextProj.pageIndex !== prevProj.pageIndex) {
      changed = true;
    }

    if (this.maybeEmitCompletedCycles()) {
      changed = true;
    }

    this.ensureWindow(nextProj.cycle);

    if (changed) this.bump();
    return changed;
  }

  /**
   * Process an incoming drum hit (MIDI, keyboard, gamepad, or piece gutter tap).
   * Searches the entire 3-cycle sliding window (`cycle - 1`, `cycle`, `cycle + 1`) so hits
   * slightly early, right on, or slightly late across a loop wrap are always matched cleanly.
   */
  registerHit(piece: PieceId, velocity: number, nowSec: number): WaitHitResult {
    if (velocity < this.minVelocity) {
      return {
        accepted: false,
        matchedStepId: null,
        matchedInstanceId: null,
        matchedCycle: null,
        releasedWait: false,
        completedStep: false,
        judgment: null,
        deltaMs: null,
      };
    }

    const target = this.targetInstanceForHit(piece, nowSec);
    if (!target) {
      return {
        accepted: true,
        matchedStepId: null,
        matchedInstanceId: null,
        matchedCycle: null,
        releasedWait: false,
        completedStep: false,
        judgment: null,
        deltaMs: null,
      };
    }

    const { instance, deltaMs } = target;
    if (!instance.step.required.includes(piece)) {
      if (this._status === "playing" || this._status === "waiting") {
        this.statsForCycle(instance.cycle).wrongHits += 1;
      }
      return {
        accepted: true,
        matchedStepId: null,
        matchedInstanceId: null,
        matchedCycle: null,
        releasedWait: false,
        completedStep: false,
        judgment: null,
        deltaMs: null,
      };
    }

    if (this._chordMode === "together") {
      this.pruneInstanceHits(instance, nowSec);
    }
    instance.partialHits.set(piece, { timeSec: nowSec, deltaMs });

    const complete = this.isInstanceSatisfied(instance, nowSec);
    let releasedWait = false;
    let judgment: Judgment | null = null;
    let finalDeltaMs: number | null = null;

    if (complete) {
      const wasWaitingThisInstance =
        this._status === "waiting" && this._waitingInstanceId === instance.instanceId;
      finalDeltaMs = wasWaitingThisInstance
        ? deltaMs
        : this.resolveInstanceDeltaMs(instance, deltaMs);
      judgment = classifyHitDelta(finalDeltaMs, this._hitWindowPreset);
      this.finalizeInstance(instance, judgment, finalDeltaMs);

      if (wasWaitingThisInstance) {
        // Temporal anchor reset: resume strictly from `nowSec` at `instance.absBeat` so the time
        // until the next note equals the exact musical interval `(nextBeat - currentBeat) * (60 / bpm)`.
        this._status = "playing";
        this._waitingInstanceId = null;
        this._waitingExpectedSec = null;
        this._continuousBeat = instance.absBeat;
        this._lastTickSec = nowSec;
        this._nextMetroBeat = Math.floor(instance.absBeat) + 1;
        releasedWait = true;
      }

      // If a late hit in Livre mode resolved the last pending note of the previous cycle, emit its report now.
      this.maybeEmitCompletedCycles();
    }

    this.bump();
    return {
      accepted: true,
      matchedStepId: instance.step.id,
      matchedInstanceId: instance.instanceId,
      matchedCycle: instance.cycle,
      releasedWait,
      completedStep: complete,
      judgment,
      deltaMs: finalDeltaMs != null ? Math.round(finalDeltaMs) : null,
    };
  }

  /**
   * Collect upcoming Web Audio metronome clicks inside `[nowSec, nowSec + lookaheadSec]`
   * on the monotonic continuous timeline (zero double-clicks or hiccups across loop wraps).
   */
  collectMetronomeClicks(nowSec: number, lookaheadSec: number): WaitMetronomeClick[] {
    if (!this._metronome || this._status !== "playing") return [];
    const secPerBeat = 60 / this._bpm;
    const clicks: WaitMetronomeClick[] = [];
    const baseBeat = this._continuousBeat;
    const horizonBeat = baseBeat + lookaheadSec / secPerBeat;

    this.materializeThrough(this.cycleForBeat(horizonBeat) + 1);

    // In Junto mode, do not schedule clicks past an upcoming unjudged instance that could freeze playhead.
    let stopBeat = Number.POSITIVE_INFINITY;
    if (this._chordMode === "together") {
      for (const inst of this._windowInstances) {
        if (inst.step.required.length === 0 || inst.judged) continue;
        if (inst.absBeat >= baseBeat - 1e-4) {
          stopBeat = inst.absBeat;
          break;
        }
      }
    }

    let guard = 0;
    while (this._nextMetroBeat <= horizonBeat + 1e-6 && guard < 16) {
      guard += 1;
      if (this._nextMetroBeat > stopBeat + 1e-4) break;
      const deltaBeats = this._nextMetroBeat - baseBeat;
      const whenSec = Math.max(nowSec, nowSec + deltaBeats * secPerBeat);
      const localBeat = ((this._nextMetroBeat % this.passageTotalBeats) + this.passageTotalBeats) % this.passageTotalBeats;
      const accent = localBeat % this.passage.beatsPerBar === 0;
      clicks.push({ whenSec, accent, beat: this._nextMetroBeat });
      this._nextMetroBeat += 1;
    }

    return clicks;
  }

  /** Snapshot for React UI updates (only needs to be pushed when `revision` changes). */
  snapshot(): WaitSnapshot {
    const proj = this.projectBeat(this._continuousBeat);
    const page = this._pages[proj.pageIndex] ?? this._pages[0];
    const waitingInst = this._waitingInstanceId
      ? this._instanceById.get(this._waitingInstanceId) ?? null
      : null;

    const satisfiedPieces: PieceId[] = [];
    const pendingPieces: PieceId[] = [];
    if (waitingInst) {
      for (const piece of waitingInst.step.required) {
        if (waitingInst.partialHits.has(piece)) satisfiedPieces.push(piece);
        else pendingPieces.push(piece);
      }
    }

    // Derive per-step visual state for the active page:
    // Prefer `cycle + 1` if an early hit already judged or partially hit beat 0 of the upcoming cycle,
    // so feedback right across the loop boundary is never erased or lost.
    const completedStepIds = new Set<number>();
    const missedStepIds = new Set<number>();
    const stepJudgments = new Map<number, Judgment>();

    for (const step of page.steps) {
      const displayInst = this.displayInstanceForStep(step.id, proj.cycle);
      if (!displayInst || !displayInst.judged) continue;
      completedStepIds.add(step.id);
      if (displayInst.judgment) stepJudgments.set(step.id, displayInst.judgment);
      if (displayInst.judgment === "miss") missedStepIds.add(step.id);
    }

    return {
      status: this._status,
      pageIndex: proj.pageIndex,
      pageCount: this._pages.length,
      playheadBeat: proj.pageBeat,
      continuousBeat: this._continuousBeat,
      cycleIndex: proj.cycle,
      bpm: this._bpm,
      difficulty: this._difficulty,
      chordMode: this._chordMode,
      hitWindowPreset: this._hitWindowPreset,
      metronome: this._metronome,
      waitingStepId: waitingInst ? waitingInst.step.id : null,
      pendingPieces,
      satisfiedPieces,
      completedStepIds,
      missedStepIds,
      stepJudgments,
      lastJudgment: this._lastJudgment,
      lastDeltaMs: this._lastDeltaMs,
      judgmentSeq: this._judgmentSeq,
      completedPasses: this._completedPasses,
      lastPassReport: this._lastPassReport,
      revision: this._revision,
    };
  }

  /** Satisfied pieces currently highlighted on a specific step (for UI rendering). */
  satisfiedForStep(stepId: number): ReadonlySet<PieceId> {
    const inst = this.displayInstanceForStep(stepId, this.cycleIndex);
    if (!inst || inst.partialHits.size === 0) return EMPTY_PIECE_SET;
    return new Set(inst.partialHits.keys());
  }

  private displayInstanceForStep(stepId: number, currentCycle: number): WaitStepInstance | null {
    const nextInst = this._instanceById.get(makeInstanceId(stepId, currentCycle + 1));
    if (nextInst && (nextInst.judged || nextInst.partialHits.size > 0)) {
      return nextInst;
    }
    return this._instanceById.get(makeInstanceId(stepId, currentCycle)) ?? null;
  }

  private cycleForBeat(beat: number): number {
    if (!(beat > 0)) return 0;
    return Math.floor(beat / this.passageTotalBeats);
  }

  private projectBeat(continuousBeat: number): {
    cycle: number;
    localPassageBeat: number;
    pageIndex: number;
    pageBeat: number;
  } {
    const safe = Math.max(0, continuousBeat);
    const cycle = this.cycleForBeat(safe);
    const localPassageBeat = safe - cycle * this.passageTotalBeats;
    let pageIndex = this._pages.length - 1;
    for (let i = 0; i < this._pages.length; i++) {
      const p = this._pages[i];
      if (localPassageBeat < p.startBeat + p.totalBeats - 1e-7) {
        pageIndex = i;
        break;
      }
    }
    const page = this._pages[pageIndex] ?? this._pages[0];
    const pageBeat = Math.max(0, Math.min(page.totalBeats, localPassageBeat - page.startBeat));
    return { cycle, localPassageBeat, pageIndex, pageBeat };
  }

  private ensureWindow(centerCycle: number) {
    const minCycle = Math.max(0, centerCycle - 1);
    const maxCycle = centerCycle + 1;
    let mutated = false;

    for (let c = minCycle; c <= maxCycle; c++) {
      if (!this._cycles.has(c)) {
        this.materializeCycle(c);
        mutated = true;
      }
    }

    // Prune cycles strictly older than `centerCycle - 1` so sliding-window memory stays bounded.
    for (const c of [...this._cycles.keys()]) {
      if (c < minCycle) {
        this.finalizeAndPruneCycle(c);
        mutated = true;
      }
    }

    if (mutated || this._windowCenterCycle !== centerCycle) {
      this._windowCenterCycle = centerCycle;
      this.rebuildWindowIndex();
    }
  }

  private materializeThrough(maxCycle: number) {
    const start = Math.max(0, this.cycleIndex - 1);
    let mutated = false;
    for (let c = start; c <= maxCycle; c++) {
      if (!this._cycles.has(c)) {
        this.materializeCycle(c);
        mutated = true;
      }
    }
    if (mutated) {
      this.rebuildWindowIndex();
    }
  }

  private materializeCycle(cycle: number) {
    const baseBeat = cycle * this.passageTotalBeats;
    const instances: WaitStepInstance[] = [];
    for (const step of this._allSteps) {
      const instanceId = makeInstanceId(step.id, cycle);
      const inst: WaitStepInstance = {
        instanceId,
        cycle,
        step,
        absBeat: baseBeat + step.absBeat,
        judged: false,
        judgment: null,
        waited: false,
        partialHits: new Map(),
      };
      instances.push(inst);
      this._instanceById.set(instanceId, inst);
    }
    this._cycles.set(cycle, instances);
    if (!this._cycleStats.has(cycle)) {
      this._cycleStats.set(cycle, emptyCycleStats());
    }
  }

  private finalizeAndPruneCycle(cycle: number) {
    const instances = this._cycles.get(cycle);
    if (instances) {
      for (const inst of instances) {
        if (inst.step.required.length > 0 && !inst.judged) {
          this.finalizeInstance(inst, "miss", getHitWindows(this._hitWindowPreset).poorMs + 1);
        }
        this._instanceById.delete(inst.instanceId);
      }
    }
    this.maybeEmitCycleReport(cycle);
    this._cycles.delete(cycle);
    this._cycleStats.delete(cycle);
  }

  private rebuildWindowIndex() {
    const sortedCycles = [...this._cycles.keys()].sort((a, b) => a - b);
    const flat: WaitStepInstance[] = [];
    for (const c of sortedCycles) {
      const list = this._cycles.get(c);
      if (list) flat.push(...list);
    }
    this._windowInstances = flat;
  }

  private resetWindowState() {
    this._cycles.clear();
    this._instanceById.clear();
    this._windowInstances = [];
    this._cycleStats.clear();
    this._windowCenterCycle = -1;
    this.ensureWindow(this.cycleForBeat(this._continuousBeat));
  }

  private statsForCycle(cycle: number): CycleStats {
    let stats = this._cycleStats.get(cycle);
    if (!stats) {
      stats = emptyCycleStats();
      this._cycleStats.set(cycle, stats);
    }
    return stats;
  }

  private finalizeInstance(inst: WaitStepInstance, judgment: Judgment, deltaMs: number) {
    if (inst.judged) return;
    inst.judged = true;
    inst.judgment = judgment;
    inst.partialHits.clear();

    const stats = this.statsForCycle(inst.cycle);
    if (judgment === "perfect") stats.perfect += 1;
    else if (judgment === "good") stats.good += 1;
    else if (judgment === "poor") stats.poor += 1;
    else stats.miss += 1;

    if (judgment !== "miss" && Number.isFinite(deltaMs)) {
      stats.deltaSumMs += deltaMs;
      stats.deltaCount += 1;
    }

    this._lastJudgment = judgment;
    this._lastDeltaMs = Number.isFinite(deltaMs) ? Math.round(deltaMs) : 0;
    this._judgmentSeq += 1;
  }

  private maybeEmitCompletedCycles(): boolean {
    let emitted = false;
    const sortedCycles = [...this._cycles.keys()].sort((a, b) => a - b);
    for (const c of sortedCycles) {
      if (this.maybeEmitCycleReport(c)) emitted = true;
    }
    return emitted;
  }

  private maybeEmitCycleReport(cycle: number): boolean {
    const stats = this._cycleStats.get(cycle);
    if (!stats || stats.reported) return false;
    // Wait until the continuous timeline has crossed the end of `cycle`.
    const cycleEndBeat = (cycle + 1) * this.passageTotalBeats;
    if (this._continuousBeat < cycleEndBeat - 1e-6) return false;

    // Wait until every required instance in `cycle` has been judged (preserves late hits right after wrap!).
    const instances = this._cycles.get(cycle);
    if (instances) {
      for (const inst of instances) {
        if (inst.step.required.length > 0 && !inst.judged) {
          return false;
        }
      }
    }

    stats.reported = true;
    const totalSteps = stats.perfect + stats.good + stats.poor + stats.miss;
    if (totalSteps <= 0) return false;

    const accuracy = computeWaitPassAccuracy({
      perfect: stats.perfect,
      good: stats.good,
      poor: stats.poor,
      miss: stats.miss,
    });
    const stars = starsFor(accuracy, totalSteps);
    const platinum = isPlatinumAccuracy(accuracy, totalSteps, stats.miss);
    const waitedSteps = Math.min(totalSteps, stats.waited);
    const fluentSteps = Math.max(0, totalSteps - waitedSteps);
    const averageMs = stats.deltaCount > 0 ? Math.round(stats.deltaSumMs / stats.deltaCount) : 0;

    this._completedPasses += 1;
    this._lastPassReport = {
      passNumber: this._completedPasses,
      cycle,
      mode: this._chordMode,
      bpm: this._bpm,
      totalSteps,
      perfect: stats.perfect,
      good: stats.good,
      poor: stats.poor,
      miss: stats.miss,
      fluentSteps,
      waitedSteps,
      wrongHits: stats.wrongHits,
      accuracy,
      stars,
      platinum,
      averageMs,
    };
    return true;
  }

  private resolveInstanceDeltaMs(inst: WaitStepInstance, fallbackMs: number): number {
    if (inst.partialHits.size === 0) return fallbackMs;
    let worst = fallbackMs;
    let found = false;
    for (const entry of inst.partialHits.values()) {
      if (!found || Math.abs(entry.deltaMs) > Math.abs(worst)) {
        worst = entry.deltaMs;
        found = true;
      }
    }
    return worst;
  }

  private targetInstanceForHit(
    piece: PieceId,
    nowSec: number,
  ): { instance: WaitStepInstance; deltaMs: number } | null {
    if (this._status === "waiting" && this._waitingInstanceId != null) {
      const inst = this._instanceById.get(this._waitingInstanceId);
      if (!inst) return null;
      const expectedSec = this._waitingExpectedSec ?? nowSec;
      return { instance: inst, deltaMs: (nowSec - expectedSec) * 1000 };
    }
    if (this._status !== "playing") return null;

    const beatsPerSec = this._bpm / 60;
    const dtSinceTick = this._lastTickSec != null ? Math.max(0, nowSec - this._lastTickSec) : 0;
    const liveBeat = this._continuousBeat + dtSinceTick * beatsPerSec;
    const poorMs = getHitWindows(this._hitWindowPreset).poorMs;

    this.materializeThrough(this.cycleForBeat(liveBeat) + 1);

    let bestMatching: { instance: WaitStepInstance; deltaMs: number } | null = null;
    let bestAny: { instance: WaitStepInstance; deltaMs: number } | null = null;

    for (const inst of this._windowInstances) {
      if (inst.step.required.length === 0 || inst.judged) continue;
      // deltaMs < 0 when early (liveBeat < inst.absBeat), > 0 when late (liveBeat > inst.absBeat).
      const deltaMs = ((liveBeat - inst.absBeat) / beatsPerSec) * 1000;
      if (deltaMs < -poorMs) break;
      if (deltaMs > poorMs) continue;

      const candidate = { instance: inst, deltaMs };
      if (!bestAny || Math.abs(deltaMs) < Math.abs(bestAny.deltaMs) - 1e-4) {
        bestAny = candidate;
      }
      const alreadyHasPiece = inst.partialHits.has(piece);
      if (inst.step.required.includes(piece) && !alreadyHasPiece) {
        if (!bestMatching || Math.abs(deltaMs) < Math.abs(bestMatching.deltaMs) - 1e-4) {
          bestMatching = candidate;
        }
      }
    }

    const chosen = bestMatching ?? bestAny;
    if (chosen && this._chordMode === "together") {
      this.pruneInstanceHits(chosen.instance, nowSec);
    }
    return chosen;
  }

  private isInstanceSatisfied(inst: WaitStepInstance, nowSec: number): boolean {
    if (inst.step.required.length === 0) return true;
    if (inst.partialHits.size === 0) return false;
    if (this._chordMode === "together") {
      this.pruneInstanceHits(inst, nowSec);
    }
    for (const piece of inst.step.required) {
      if (!inst.partialHits.has(piece)) return false;
    }
    return true;
  }

  private pruneAllTogetherHits(nowSec: number) {
    for (const inst of this._windowInstances) {
      this.pruneInstanceHits(inst, nowSec);
    }
  }

  private pruneInstanceHits(inst: WaitStepInstance, nowSec: number): boolean {
    if (inst.partialHits.size === 0) return false;
    const before = inst.partialHits.size;
    const cutoff = nowSec - this.togetherWindowSec;
    for (const [piece, hit] of inst.partialHits) {
      if (hit.timeSec < cutoff) inst.partialHits.delete(piece);
    }
    return inst.partialHits.size !== before;
  }

  private reconcileWaitState(nowSec?: number) {
    if (this._status !== "waiting" || this._waitingInstanceId == null) return;
    const inst = this._instanceById.get(this._waitingInstanceId);
    const t = nowSec ?? this._lastTickSec ?? 0;
    if (!inst || inst.step.required.length === 0 || this.isInstanceSatisfied(inst, t)) {
      if (inst && inst.step.required.length > 0) {
        const expectedSec = this._waitingExpectedSec ?? t;
        const deltaMs = (t - expectedSec) * 1000;
        this.finalizeInstance(inst, classifyHitDelta(deltaMs, this._hitWindowPreset), deltaMs);
      } else if (inst) {
        inst.judged = true;
        inst.partialHits.clear();
      }
      this._status = "playing";
      this._waitingInstanceId = null;
      this._waitingExpectedSec = null;
      this._lastTickSec = nowSec ?? this._lastTickSec;
      this._nextMetroBeat = Math.floor(this._continuousBeat) + 1;
    }
  }

  private rebuildPages() {
    const allowedByDifficulty = filterNotesByDifficulty(this.passage.notes, this._difficulty);
    const beatsPerBar = this.passage.beatsPerBar;
    const totalBars = Math.max(1, this.passage.barCount);
    const pageCount = Math.max(1, Math.ceil(totalBars / this.barsPerPage));

    const pages: WaitPage[] = [];
    const allSteps: WaitStep[] = [];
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
        const step: WaitStep = {
          id: nextStepId++,
          page: pageIdx,
          absBeat: anchorBeat,
          pageBeat: Math.max(0, anchorBeat - startBeat),
          required,
          notes: stepNotes,
        };
        steps.push(step);
        allSteps.push(step);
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
    this._allSteps = allSteps;

    // Refresh step references inside active window instances without losing existing progress when toggling pieces/difficulty.
    if (this._cycles.size === 0) {
      this.ensureWindow(this.cycleForBeat(this._continuousBeat));
    } else {
      const stepById = new Map<number, WaitStep>(allSteps.map((s) => [s.id, s]));
      for (const [cycle, list] of this._cycles) {
        const refreshed: WaitStepInstance[] = [];
        for (const inst of list) {
          const updated = stepById.get(inst.step.id);
          if (!updated) {
            this._instanceById.delete(inst.instanceId);
            continue;
          }
          const nextInst: WaitStepInstance = {
            ...inst,
            step: updated,
          };
          refreshed.push(nextInst);
          this._instanceById.set(nextInst.instanceId, nextInst);
        }
        this._cycles.set(cycle, refreshed);
      }
      this.rebuildWindowIndex();
    }
  }

  private bump() {
    this._revision += 1;
  }
}

function makeInstanceId(stepId: number, cycle: number): string {
  return `${stepId}_cycle_${cycle}`;
}

const EMPTY_PIECE_SET: ReadonlySet<PieceId> = new Set();

export function clampWaitBpm(value: number): number {
  if (!Number.isFinite(value)) return 120;
  return Math.max(20, Math.min(300, Math.round(value)));
}
