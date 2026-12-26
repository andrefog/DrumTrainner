import {
  classifyHitDelta,
  DEFAULT_HIT_WINDOW_PRESET,
  getHitWindows,
  type HitWindowPresetId,
} from "../judge/hitWindows";
import { tendencyLabel, type SessionSummary, type TendencyLabel } from "../judge/scoring";
import { hitTrace } from "../debug/hitTrace";
import { computeTimingStats } from "./consistency";
import { accuracyOf, isPlatinumAccuracy, starsFor } from "../learn/stars";
import type { StarRating } from "../learn/types";
import type { StickingOrigin } from "../notation/sticking";
import type { PracticeStartMode } from "../prefs/uiPrefs";
import { LANE_ORDER } from "../render/laneLayout";
import { countInClicks, countInSpanBeats, type CountInStyle } from "../train/countIn";
import type { Hand, Judgment, PieceId } from "../types/score";
import {
  collectRollingLoopWindow,
  type PieceJudgmentEntry,
  type RollingWindowResult,
} from "./rollingLoopWindow";
import type { WaitPassage, WaitPassageNote } from "./waitPassage";

export type { PracticeStartMode };
export type WaitStartMode = PracticeStartMode | "immediate";
export type WaitCountInStyle = Exclude<CountInStyle, "off">;

export const PRACTICE_START_MODE_IDS: readonly PracticeStartMode[] = ["count-in", "first-hit"];
export const PRACTICE_START_MODE_LABEL: Record<PracticeStartMode, string> = {
  "count-in": "Contagem",
  "first-hit": "1º toque",
};
export const PRACTICE_START_MODE_HINT: Record<PracticeStartMode, string> = {
  "count-in": "Contagem (1, 2, 1-2-3-4) antes de começar",
  "first-hit": "Começa direto ao tocar a 1ª nota",
};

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
export type WaitStatus =
  | "briefing"
  | "ready"
  | "counting_in"
  | "armed"
  | "playing"
  | "waiting"
  | "finished";

export type WaitChallengeProgress = {
  readonly targetCycles: number | null;
  readonly completedCycles: number;
  readonly judgedSteps: number;
  readonly totalGoalSteps: number | null;
  readonly perfect: number;
  readonly good: number;
  readonly poor: number;
  readonly miss: number;
  readonly wrongHits: number;
  readonly combo: number;
  readonly maxCombo: number;
  readonly accuracy: number;
  readonly stars: StarRating;
  readonly platinum: boolean;
  readonly averageMs: number;
  readonly jitterMs: number;
  readonly tendency: TendencyLabel;
  readonly hitDeltasMs: readonly number[];
};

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
  startMode?: WaitStartMode;
  countInStyle?: WaitCountInStyle;
  hitWindowPreset?: HitWindowPresetId;
  enabledPieces?: ReadonlySet<PieceId>;
  metronome?: boolean;
  /** When true, engine boots in `briefing` (pre-start rules overlay) with clock frozen. */
  initialBriefing?: boolean;
  /** Fixed cycle goal for Learn mini-games (e.g. 4 loops); null/omitted = infinite free loop. */
  targetCycles?: number | null;
  /** When true, alternates even listen (guide audio) cycles with odd player turn cycles. */
  callResponse?: boolean;
  /** Optional pause/rest duration between Listen & Repeat turns. */
  callResponsePause?: CallResponsePauseId;
  /** When true, plays guide drum hits during player cycles (used by the Wait Mode sound toggle when no backing audio exists). */
  guideAudio?: boolean;
  /** Maximum spread (seconds) between pieces of a chord in "together" mode. */
  togetherWindowSec?: number;
  /** Minimum MIDI velocity accepted (filters ultra-low electrical noise). */
  minVelocity?: number;
};

export type WaitCallPhase = "off" | "listen" | "pause" | "play";

export type CallResponsePauseId = "none" | "2-beats" | "1-bar";

export const CALL_RESPONSE_PAUSE_IDS: readonly CallResponsePauseId[] = ["none", "2-beats", "1-bar"];

export const CALL_RESPONSE_PAUSE_LABEL: Record<CallResponsePauseId, string> = {
  none: "Sem pausa",
  "2-beats": "2 tempos",
  "1-bar": "1 compasso",
};

export type WaitGuideHit = {
  whenSec: number;
  piece: PieceId;
  vel: number;
  flam: boolean;
};

export type WaitMetronomeClick = {
  whenSec: number;
  accent: boolean;
  beat: number;
};

export type WaitOutOfWindowHintKind =
  | "early"
  | "late"
  | "outside"
  | "wait_turn"
  | "muted_piece";

export type WaitOutOfWindowHint = {
  readonly kind: WaitOutOfWindowHintKind;
  readonly label: string;
  readonly deltaMs: number | null;
  readonly piece: PieceId;
  readonly seq: number;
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
  outOfWindowHint?: WaitOutOfWindowHint | null;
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
  jitterMs: number;
};

export type WaitSnapshot = {
  status: WaitStatus;
  startMode: WaitStartMode;
  countInStyle: WaitCountInStyle;
  countInLabel: string | null;
  pageIndex: number;
  pageCount: number;
  playheadBeat: number;
  /** Monotonic beat across all loop cycles (negative during count-in, never resets on wrap). */
  continuousBeat: number;
  /** Monotonic timeline position in seconds (`continuousBeat * 60 / bpm`). */
  continuousTimeSec: number;
  /** Active 0-based loop cycle index derived from `continuousBeat`. */
  cycleIndex: number;
  bpm: number;
  difficulty: WaitDifficulty;
  chordMode: WaitChordMode;
  hitWindowPreset: HitWindowPresetId;
  metronome: boolean;
  guideAudio: boolean;
  callResponse: boolean;
  callResponsePause: CallResponsePauseId;
  callPhase: WaitCallPhase;
  callPauseBeatsLeft: number;
  callNextTurn: "listen" | "play" | null;
  waitingStepId: number | null;
  armedPieces: readonly PieceId[];
  armedWrongPiece: PieceId | null;
  armedHintSeq: number;
  pendingPieces: readonly PieceId[];
  satisfiedPieces: readonly PieceId[];
  completedStepIds: ReadonlySet<number>;
  missedStepIds: ReadonlySet<number>;
  stepJudgments: ReadonlyMap<number, Judgment>;
  lastJudgment: Judgment | null;
  lastDeltaMs: number;
  judgmentSeq: number;
  lastOutOfWindowHint: WaitOutOfWindowHint | null;
  completedPasses: number;
  lastPassReport: WaitPassReport | null;
  challenge: WaitChallengeProgress;
  challengeResult: WaitChallengeProgress | null;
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

/** Converts a completed WaitMode pass or challenge into a canonical SessionSummary for Learn & Drills persistence. */
export function waitPassToSessionSummary(
  report: WaitPassReport | WaitChallengeProgress,
): SessionSummary {
  const hits = report.perfect + report.good + report.poor;
  const maxCombo = "maxCombo" in report ? report.maxCombo : hits;
  return {
    score: report.perfect * 100 + report.good * 50 + report.poor * 25,
    accuracy: report.accuracy,
    perfect: report.perfect,
    good: report.good,
    poor: report.poor,
    miss: report.miss,
    maxCombo,
    averageMs: report.averageMs,
    tendency: tendencyLabel(report.averageMs),
    jitterMs: report.jitterMs,
    hitDeltasMs: "hitDeltasMs" in report ? report.hitDeltasMs : undefined,
  };
}

const CHORD_GROUP_EPS_BEATS = 0.04;
const EIGHTH_GRID_EPS = 0.06;
const BEGINNER_PIECES = new Set<PieceId>(["kick", "snare", "hihat_closed", "hihat_open", "ride"]);
const DEFAULT_BARS_PER_PAGE = 2;
const DEFAULT_TOGETHER_WINDOW_SEC = 0.16;
/** InputHub already applies `global.midi.minVelocity`; default 0 avoids silently dropping accepted MIDI hits. */
const DEFAULT_MIN_VELOCITY = 0;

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
  guideScheduled: boolean;
  partialHits: Map<PieceId, PartialPieceHit>;
  pieceJudgments: Map<PieceId, PieceJudgmentEntry>;
};

type ScheduledCountInBeat = {
  readonly beat: number;
  readonly label: string;
  readonly accent: boolean;
  scheduled: boolean;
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
  hitDeltasMs: number[];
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
    hitDeltasMs: [],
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

  // Intermediate: keeps groove + fills across kit pieces and explicit rudiment grace notes
  // (e.g. flams / drags at vel ~40), dropping only isolated soft groove ghosts (<45) and pedal chicks.
  const mid = notes.filter((n, idx) => {
    if (n.piece === "hihat_pedal") return false;
    if (n.graceHand != null) return true;
    if (isRudimentGraceCompanion(notes, idx)) return true;
    if (n.vel < 45) return false;
    return isNearMultiple(n.beatInBar, 4);
  });
  return new Set(mid.length > 0 ? mid : notes);
}

function isRudimentGraceCompanion(notes: readonly WaitPassageNote[], idx: number): boolean {
  const note = notes[idx];
  for (let j = idx + 1; j < notes.length; j++) {
    const next = notes[j];
    const gap = next.absBeat - note.absBeat;
    if (gap > 0.14) break;
    if (gap > 1e-4 && next.piece === note.piece && (next.graceHand != null || next.vel >= 100)) {
      return true;
    }
  }
  return false;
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
  private _startMode: WaitStartMode;
  private _countInStyle: WaitCountInStyle;
  private _hitWindowPreset: HitWindowPresetId;
  private _enabledPieces: Set<PieceId>;
  private _metronome: boolean;
  private _guideAudio: boolean;
  private _callResponse: boolean;
  private _callResponsePause: CallResponsePauseId;
  private readonly togetherWindowSec: number;
  private readonly minVelocity: number;

  private _pages: WaitPage[] = [];
  private _allSteps: WaitStep[] = [];
  private _status: WaitStatus = "ready";
  /** Monotonic beat advancing continuously across loop cycles (`-countIn -> 0 -> loopLen -> 2*loopLen -> ...`). */
  private _continuousBeat = 0;
  private _lastTickSec: number | null = null;
  /** AudioContext time corresponding to continuous beat 0 once anchored (`nowSec - firstNoteTimeSec`). */
  private _anchorAudioTimeSec: number | null = null;
  private _waitingInstanceId: string | null = null;
  /** Exact AudioContext time when the playhead reached the awaited instance's Hit Line in Junto mode. */
  private _waitingExpectedSec: number | null = null;
  /** Armed instance awaiting the first valid drum hit in `first-hit` mode. */
  private _armedInstanceId: string | null = null;
  private _armedWrongPiece: PieceId | null = null;
  private _armedHintSeq = 0;
  /** Grace window for remaining voices of an opening simultaneous chord in `first-hit` mode. */
  private _initialChordGraceInstanceId: string | null = null;
  private _initialChordAnchorSec: number | null = null;
  /** Negative-beat count-in clicks when `startMode === "count-in"`. */
  private _countInQueue: ScheduledCountInBeat[] = [];
  private _countInLabel: string | null = null;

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
  private _lastHint: WaitOutOfWindowHint | null = null;
  private _hintSeq = 0;

  private _completedPasses = 0;
  private _lastPassReport: WaitPassReport | null = null;
  private readonly _targetCycles: number | null;
  private _sessionPerfect = 0;
  private _sessionGood = 0;
  private _sessionPoor = 0;
  private _sessionMiss = 0;
  private _sessionWrongHits = 0;
  private _sessionDeltaSumMs = 0;
  private _sessionDeltaCount = 0;
  private _sessionHitDeltasMs: number[] = [];
  private _combo = 0;
  private _maxCombo = 0;
  private _challengeResult: WaitChallengeProgress | null = null;

  constructor(passage: WaitPassage, options: WaitEngineOptions = {}) {
    this.passage = passage;
    this.barsPerPage = Math.max(1, Math.round(options.barsPerPage ?? DEFAULT_BARS_PER_PAGE));
    this.passageTotalBeats = Math.max(1, passage.barCount) * Math.max(1, passage.beatsPerBar);
    this._bpm = clampWaitBpm(options.bpm ?? passage.bpm);
    this._difficulty = options.difficulty ?? "full";
    this._chordMode = options.chordMode ?? "together";
    this._startMode = options.startMode ?? "immediate";
    this._countInStyle = options.countInStyle ?? "classic";
    this._hitWindowPreset = options.hitWindowPreset ?? DEFAULT_HIT_WINDOW_PRESET;
    this._metronome = options.metronome ?? false;
    this._guideAudio = Boolean(options.guideAudio);
    this._callResponse = Boolean(options.callResponse);
    this._callResponsePause = options.callResponsePause ?? "none";
    this._targetCycles =
      options.targetCycles != null && Number.isFinite(options.targetCycles) && options.targetCycles >= 1
        ? Math.round(options.targetCycles)
        : null;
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
    if (options.initialBriefing) {
      this._status = "briefing";
    }
    if (this._startMode === "first-hit" && !this._callResponse) {
      const first = this.findFirstRequiredInstance(0);
      if (first) this._continuousBeat = first.absBeat;
    }
  }

  get pages(): readonly WaitPage[] {
    return this._pages;
  }

  get continuousBeat(): number {
    return this._continuousBeat;
  }

  get continuousTimeSec(): number {
    return this._continuousBeat * (60 / this._bpm);
  }

  get anchorAudioTimeSec(): number | null {
    return this._anchorAudioTimeSec;
  }

  get startMode(): WaitStartMode {
    return this._startMode;
  }

  get countInStyle(): WaitCountInStyle {
    return this._countInStyle;
  }

  get countInLabel(): string | null {
    return this._countInLabel;
  }

  get armedPieces(): readonly PieceId[] {
    if (this._status !== "armed" || !this._armedInstanceId) return EMPTY_PIECE_LIST;
    return this._instanceById.get(this._armedInstanceId)?.step.required ?? EMPTY_PIECE_LIST;
  }

  get armedInstanceId(): string | null {
    return this._armedInstanceId;
  }

  get waitingInstanceId(): string | null {
    return this._waitingInstanceId;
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

  get guideAudio(): boolean {
    return this._guideAudio;
  }

  get callResponse(): boolean {
    return this._callResponse;
  }

  get callResponsePause(): CallResponsePauseId {
    return this._callResponsePause;
  }

  get callResponsePauseBeats(): number {
    if (!this._callResponse) return 0;
    if (this._callResponsePause === "2-beats") return 2;
    if (this._callResponsePause === "1-bar") return Math.max(1, this.passage.beatsPerBar);
    return 0;
  }

  get cycleStrideBeats(): number {
    return this.passageTotalBeats + this.callResponsePauseBeats;
  }

  get callPhase(): WaitCallPhase {
    if (!this._callResponse) return "off";
    if (this._continuousBeat < 0) return "listen";
    const stride = this.cycleStrideBeats;
    const cycle = this.cycleForBeat(this._continuousBeat);
    const localBeat = this._continuousBeat - cycle * stride;
    if (this.callResponsePauseBeats > 0 && localBeat >= this.passageTotalBeats - 1e-6) {
      return "pause";
    }
    return this.isListenCycle(cycle) ? "listen" : "play";
  }

  get callPauseBeatsLeft(): number {
    if (this.callPhase !== "pause") return 0;
    const stride = this.cycleStrideBeats;
    const cycle = this.cycleForBeat(this._continuousBeat);
    const localBeat = this._continuousBeat - cycle * stride;
    return Math.max(1, Math.ceil(stride - localBeat - 1e-6));
  }

  get callNextTurn(): "listen" | "play" | null {
    if (!this._callResponse) return null;
    const cycle = this.cycleForBeat(Math.max(0, this._continuousBeat));
    return this.isListenCycle(cycle) ? "play" : "listen";
  }

  private isListenCycle(cycle: number): boolean {
    return this._callResponse && cycle >= 0 && cycle % 2 === 0;
  }

  private maxActiveCycle(): number {
    if (this._targetCycles == null) return Number.POSITIVE_INFINITY;
    return this._callResponse ? this._targetCycles * 2 : this._targetCycles;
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

  /** Switch between `count-in`, `first-hit`, or `immediate` start behavior. */
  setStartMode(mode: WaitStartMode, nowSec?: number) {
    if (this._startMode === mode) return;
    this._startMode = mode;
    if (this._status === "armed" && mode === "count-in" && nowSec != null) {
      this.enterCountIn(nowSec);
      this.bump();
      return;
    }
    if (this._status === "counting_in" && mode === "first-hit") {
      this.enterArmed(nowSec);
      this.bump();
      return;
    }
    if (this._status === "ready" || this._status === "briefing") {
      if (mode === "first-hit" && !this._callResponse) {
        const first = this.findFirstRequiredInstance(0);
        this._continuousBeat = first ? first.absBeat : 0;
      } else {
        this._continuousBeat = 0;
      }
    }
    this.bump();
  }

  setCountInStyle(style: WaitCountInStyle) {
    if (this._countInStyle === style) return;
    this._countInStyle = style;
    this.bump();
  }

  get targetCycles(): number | null {
    return this._targetCycles;
  }

  /** Confirm the pre-start briefing card (or replay from finished) and enter `armed` or `counting_in`. */
  beginFromBriefing(nowSec: number, outputLatencySec = 0) {
    this.resetSessionCounters();
    this._status = "ready";
    this.play(nowSec, outputLatencySec);
  }

  /** Finish an active free-loop session on demand to inspect the mini-game summary. */
  finishSession() {
    if (this._status === "finished") return;
    this._waitingInstanceId = null;
    this._waitingExpectedSec = null;
    this._armedInstanceId = null;
    this._armedWrongPiece = null;
    this._initialChordGraceInstanceId = null;
    this._initialChordAnchorSec = null;
    this._countInQueue = [];
    this._countInLabel = null;
    this._lastTickSec = null;
    this._challengeResult = this.buildChallengeProgress();
    this._status = "finished";
    this.bump();
  }

  /** Start or resume playback anchored at `nowSec` (`AudioContext.currentTime - outputLatencySec`). */
  play(nowSec: number, outputLatencySec = 0) {
    if (
      this._status === "playing" ||
      this._status === "counting_in" ||
      this._status === "armed"
    ) {
      return;
    }
    if (this._status === "briefing" || this._status === "finished") {
      this.beginFromBriefing(nowSec, outputLatencySec);
      return;
    }
    if (this._status === "waiting") {
      this._lastTickSec = nowSec;
      return;
    }
    if (this._startMode === "count-in") {
      this.enterCountIn(nowSec, outputLatencySec);
      this.bump();
      return;
    }
    if (this._startMode === "first-hit") {
      if (this._callResponse) {
        this.enterCountIn(nowSec, outputLatencySec);
      } else {
        this.enterArmed(nowSec);
      }
      this.bump();
      return;
    }
    if (outputLatencySec > 0 && this._continuousBeat === 0) {
      this._continuousBeat = -(outputLatencySec / (60 / this._bpm));
    }
    this._status = "playing";
    this._lastTickSec = nowSec;
    this._anchorAudioTimeSec = nowSec - this._continuousBeat * (60 / this._bpm);
    this._nextMetroBeat = Math.max(0, Math.ceil(this._continuousBeat - 1e-6));
    this.ensureWindow(this.cycleIndex);
    this.bump();
  }

  /** Pause playback cleanly (cancels active count-in or armed state back to ready). */
  pause() {
    if (this._status === "ready" || this._status === "briefing" || this._status === "finished") {
      return;
    }
    const wasCountIn = this._status === "counting_in";
    this._status = "ready";
    this._waitingInstanceId = null;
    this._waitingExpectedSec = null;
    this._armedInstanceId = null;
    this._armedWrongPiece = null;
    this._initialChordGraceInstanceId = null;
    this._initialChordAnchorSec = null;
    this._countInQueue = [];
    this._countInLabel = null;
    this._lastTickSec = null;
    if (wasCountIn) {
      this._continuousBeat = 0;
    }
    this.bump();
  }

  /** Restart from cycle 0. If `keepPlaying` is true, restarts honoring the active `startMode`. */
  restart(nowSec?: number, keepPlaying = false, outputLatencySec = 0) {
    this._waitingInstanceId = null;
    this._waitingExpectedSec = null;
    this._armedInstanceId = null;
    this._armedWrongPiece = null;
    this._initialChordGraceInstanceId = null;
    this._initialChordAnchorSec = null;
    this._countInQueue = [];
    this._countInLabel = null;
    this._anchorAudioTimeSec = null;
    this._continuousBeat = 0;
    this.resetSessionCounters();
    this.resetWindowState();
    this._lastJudgment = null;
    this._lastDeltaMs = 0;
    this._lastHint = null;
    this._nextMetroBeat = 0;
    if (keepPlaying && nowSec != null) {
      this._status = "ready";
      this.play(nowSec, outputLatencySec);
      return;
    }
    this._status = "ready";
    this._lastTickSec = null;
    if (this._startMode === "first-hit" && !this._callResponse) {
      const first = this.findFirstRequiredInstance(0);
      if (first) this._continuousBeat = first.absBeat;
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

  setGuideAudio(on: boolean) {
    if (this._guideAudio === on) return;
    this._guideAudio = on;
    // Avoid dumping already-passed notes when toggling guide audio ON mid-phrase.
    for (const inst of this._windowInstances) {
      if (this.isListenCycle(inst.cycle)) continue;
      inst.guideScheduled = on ? inst.absBeat < this._continuousBeat - 0.05 : false;
    }
    this.bump();
  }

  setCallResponsePause(next: CallResponsePauseId, nowSec?: number) {
    if (this._callResponsePause === next) return;
    if (this._status === "playing" && nowSec != null) {
      this.advance(nowSec);
    }
    this._callResponsePause = next;
    if (this._callResponse) {
      this._continuousBeat = 0;
      this._nextMetroBeat = 0;
      this.resetWindowState();
    }
    this.bump();
  }

  setCallResponse(on: boolean, nowSec?: number) {
    if (this._callResponse === on) return;
    this._callResponse = on;
    if (this._callResponsePause !== "none") {
      this._continuousBeat = 0;
      this._nextMetroBeat = 0;
      this.resetWindowState();
    }
    if (on) {
      if (this._status === "waiting" && this.isListenCycle(this.cycleIndex)) {
        this._status = "playing";
        this._waitingInstanceId = null;
        this._waitingExpectedSec = null;
        this._lastTickSec = nowSec ?? this._lastTickSec;
        this._nextMetroBeat = Math.floor(this._continuousBeat) + 1;
      } else if (this._status === "armed" && nowSec != null) {
        this.enterCountIn(nowSec);
      } else if (this._status === "briefing" || this._status === "ready") {
        this._continuousBeat = 0;
      }
    } else if (
      (this._status === "briefing" || this._status === "ready") &&
      this._startMode === "first-hit"
    ) {
      const first = this.findFirstRequiredInstance(0);
      this._continuousBeat = first ? first.absBeat : 0;
    }
    this.bump();
  }

  setDifficulty(next: WaitDifficulty, nowSec?: number) {
    if (this._difficulty === next) return;
    this._difficulty = next;
    this.rebuildPages();
    this.reconcileArmedOrWait(nowSec);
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
      this.reconcileArmedOrWait(nowSec);
    }
    this.bump();
  }

  setPieceEnabled(piece: PieceId, enabled: boolean, nowSec?: number) {
    const had = this._enabledPieces.has(piece);
    if (had === enabled) return;
    if (enabled) this._enabledPieces.add(piece);
    else this._enabledPieces.delete(piece);
    this.rebuildPages();
    this.reconcileArmedOrWait(nowSec);
    this.bump();
  }

  /**
   * Returns continuously ordered visible steps and bar/beat/cycle-boundary markers
   * for the rolling 5-line percussion staff across `[continuousTimeSec - pastSec, continuousTimeSec + lookaheadSec]`.
   */
  getRollingWindow(lookaheadSec: number, pastSec = 1.2): RollingWindowResult {
    return collectRollingLoopWindow({
      allSteps: this._allSteps,
      instancesByCycle: this._cycles,
      passageTotalBeats: this.passageTotalBeats,
      cycleStrideBeats: this.cycleStrideBeats,
      beatsPerBar: this.passage.beatsPerBar,
      sourceStartBar: this.passage.sourceStartBar,
      bpm: this._bpm,
      continuousBeat: this._continuousBeat,
      lookaheadSec,
      pastSec,
    });
  }

  /**
   * Advance the monotonic continuous timeline using `AudioContext.currentTime`.
   * Returns true if discrete UI state (status/page/cycle/wait/judgment/countIn) changed.
   */
  advance(nowSec: number): boolean {
    // BRIEFING / FINISHED / ARMED: clock stays frozen; zero misses ever!
    if (
      this._status === "briefing" ||
      this._status === "finished" ||
      this._status === "armed"
    ) {
      return false;
    }

    if (this._status === "counting_in") {
      return this.advanceCountIn(nowSec);
    }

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
    return this.advancePlaying(nowSec);
  }

  private advanceCountIn(nowSec: number): boolean {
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
    const targetBeat = prevBeat + dt * beatsPerSec;

    if (targetBeat < 0) {
      this._continuousBeat = targetBeat;
      const nextLabel = this.resolveCountInLabel(targetBeat);
      if (nextLabel !== this._countInLabel) {
        this._countInLabel = nextLabel;
        this.bump();
        return true;
      }
      return false;
    }

    // Crossed beat 0 -> transition seamlessly from count-in into playing cycle 0!
    const downbeatSec = prevTickSec + Math.max(0, 0 - prevBeat) / beatsPerSec;
    this._status = "playing";
    this._countInLabel = null;
    this._countInQueue = [];
    this._continuousBeat = 0;
    this._lastTickSec = downbeatSec;
    this._anchorAudioTimeSec = downbeatSec;

    if (nowSec > downbeatSec + 1e-7) {
      this.advancePlaying(nowSec);
    }
    this.bump();
    return true;
  }

  private advancePlaying(nowSec: number): boolean {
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

    // Check expiration of opening simultaneous-chord grace window in first-hit mode
    if (this._initialChordGraceInstanceId != null) {
      const graceInst = this._instanceById.get(this._initialChordGraceInstanceId);
      if (!graceInst || graceInst.judged) {
        this._initialChordGraceInstanceId = null;
        this._initialChordAnchorSec = null;
      } else {
        const elapsed = nowSec - (this._initialChordAnchorSec ?? nowSec);
        const graceLimit = this._chordMode === "together" ? Math.min(this.togetherWindowSec, poorSec) : poorSec;
        if (elapsed > graceLimit) {
          this.finalizeInstance(graceInst, "miss", elapsed * 1000);
          this._initialChordGraceInstanceId = null;
          this._initialChordAnchorSec = null;
          changed = true;
        }
      }
    }

    const maxCycle = this.maxActiveCycle();
    if (this._chordMode === "together") {
      // JUNTO MODE: walk unrolled instances in continuous order, freezing seamlessly across wraps.
      for (const inst of this._windowInstances) {
        if (inst.step.required.length === 0 || inst.judged) continue;
        if (this.isListenCycle(inst.cycle)) continue;
        if (inst.cycle >= maxCycle) continue;
        if (inst.instanceId === this._initialChordGraceInstanceId) continue;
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
        if (this.isListenCycle(inst.cycle)) continue;
        if (inst.cycle >= maxCycle) continue;
        const lateSec = (targetBeat - inst.absBeat) / beatsPerSec;
        if (lateSec > poorSec) {
          this.finalizeInstance(inst, "miss", lateSec * 1000);
          if (inst.instanceId === this._initialChordGraceInstanceId) {
            this._initialChordGraceInstanceId = null;
            this._initialChordAnchorSec = null;
          }
          changed = true;
        }
      }
    }

    const prevPhase = this.callPhase;
    const prevPauseLeft = this.callPauseBeatsLeft;
    this._continuousBeat = targetBeat;

    const nextProj = this.projectBeat(this._continuousBeat);
    if (
      nextProj.cycle !== prevProj.cycle ||
      nextProj.pageIndex !== prevProj.pageIndex ||
      this.callPhase !== prevPhase ||
      this.callPauseBeatsLeft !== prevPauseLeft
    ) {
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
   * Process an incoming drum hit (MIDI, keyboard, gamepad, or piece strip tap).
   * Handles `armed` (`first-hit` anchor + single/chord validation), `counting_in` (early downbeat),
   * and normal `playing`/`waiting` across the 3-cycle sliding window.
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

    if (this._status === "briefing" || this._status === "finished") {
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

    if (this._status === "armed") {
      return this.registerArmedHit(piece, nowSec);
    }

    if (!this._enabledPieces.has(piece)) {
      const hint = this.recordOutOfWindowHint("muted_piece", "Peça desativada", null, piece);
      return {
        accepted: true,
        matchedStepId: null,
        matchedInstanceId: null,
        matchedCycle: null,
        releasedWait: false,
        completedStep: false,
        judgment: null,
        deltaMs: null,
        outOfWindowHint: hint,
      };
    }

    if (
      this._callResponse &&
      (this.callPhase === "listen" || this.callPhase === "pause") &&
      this.targetInstanceForHit(piece, nowSec) == null
    ) {
      const hint = this.recordOutOfWindowHint("wait_turn", "Aguarde sua vez", null, piece);
      return {
        accepted: true,
        matchedStepId: null,
        matchedInstanceId: null,
        matchedCycle: null,
        releasedWait: false,
        completedStep: false,
        judgment: null,
        deltaMs: null,
        outOfWindowHint: hint,
      };
    }

    const target = this.targetInstanceForHit(piece, nowSec);
    if (!target) {
      const hint = this.buildNoMatchHint(piece, nowSec);
      return {
        accepted: true,
        matchedStepId: null,
        matchedInstanceId: null,
        matchedCycle: null,
        releasedWait: false,
        completedStep: false,
        judgment: null,
        deltaMs: null,
        outOfWindowHint: hint,
      };
    }

    const { instance, deltaMs } = target;
    if (!instance.step.required.includes(piece)) {
      if (this._status === "playing" || this._status === "waiting") {
        this.statsForCycle(instance.cycle).wrongHits += 1;
        this._sessionWrongHits += 1;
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
    const pieceJudgment = classifyHitDelta(deltaMs, this._hitWindowPreset);
    instance.partialHits.set(piece, { timeSec: nowSec, deltaMs });
    instance.pieceJudgments.set(piece, { judgment: pieceJudgment, deltaMs: Math.round(deltaMs) });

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
      const rawJudgment = classifyHitDelta(finalDeltaMs, this._hitWindowPreset);
      // In Junto ("together") mode, waiting on the Hit Line is assisted practice:
      // a late strike past `poorMs` completes the note as a late assisted hit (`poor`)
      // instead of punishing the learner with a `miss`.
      judgment = wasWaitingThisInstance && rawJudgment === "miss" ? "poor" : rawJudgment;
      this._lastHint = null;
      this.finalizeInstance(instance, judgment, finalDeltaMs);
      if (instance.instanceId === this._initialChordGraceInstanceId) {
        this._initialChordGraceInstanceId = null;
        this._initialChordAnchorSec = null;
      }

      if (wasWaitingThisInstance) {
        // Temporal anchor reset: resume strictly from `nowSec` at `instance.absBeat` so the time
        // until the next note equals the exact musical interval `(nextBeat - currentBeat) * (60 / bpm)`.
        this._status = "playing";
        this._waitingInstanceId = null;
        this._waitingExpectedSec = null;
        this._continuousBeat = instance.absBeat;
        this._lastTickSec = nowSec;
        this._anchorAudioTimeSec = nowSec - instance.absBeat * (60 / this._bpm);
        this._nextMetroBeat = Math.floor(instance.absBeat + 1e-6) + 1;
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
      deltaMs: finalDeltaMs != null ? Math.round(finalDeltaMs) || 0 : null,
    };
  }

  private registerArmedHit(piece: PieceId, nowSec: number): WaitHitResult {
    const inst = this._armedInstanceId ? this._instanceById.get(this._armedInstanceId) : null;
    if (!inst) {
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

    // Wrong piece while armed: ignore for start & scoring, emit gentle hint without dirtying score.
    if (!inst.step.required.includes(piece)) {
      this._armedWrongPiece = piece;
      this._armedHintSeq += 1;
      this.bump();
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

    // Valid opening strike! Anchor clock right now at `nowSec - firstNoteTimeSec`.
    const secPerBeat = 60 / this._bpm;
    const firstNoteTimeSec = inst.absBeat * secPerBeat;
    this._armedWrongPiece = null;
    this._armedInstanceId = null;
    this._lastHint = null;
    this._status = "playing";
    this._continuousBeat = inst.absBeat;
    this._anchorAudioTimeSec = nowSec - firstNoteTimeSec;
    this._lastTickSec = nowSec;
    // Schedule metronome strictly from the NEXT beat after the anchor (zero double-click on 1st hit!).
    this._nextMetroBeat = Math.floor(inst.absBeat + 1e-6) + 1;

    inst.partialHits.set(piece, { timeSec: nowSec, deltaMs: 0 });
    inst.pieceJudgments.set(piece, { judgment: "perfect", deltaMs: 0 });

    const complete = this.isInstanceSatisfied(inst, nowSec);
    if (complete) {
      this.finalizeInstance(inst, "perfect", 0);
      this._initialChordGraceInstanceId = null;
      this._initialChordAnchorSec = null;
    } else {
      // Simultaneous opening chord (e.g. kick + hihat_closed): anchor is live, remaining voices stay eligible!
      this._initialChordGraceInstanceId = inst.instanceId;
      this._initialChordAnchorSec = nowSec;
      this._lastJudgment = "perfect";
      this._lastDeltaMs = 0;
      this._judgmentSeq += 1;
    }

    this.bump();
    return {
      accepted: true,
      matchedStepId: inst.step.id,
      matchedInstanceId: inst.instanceId,
      matchedCycle: inst.cycle,
      releasedWait: true,
      completedStep: complete,
      judgment: "perfect",
      deltaMs: 0,
    };
  }

  /**
   * Collect upcoming Web Audio metronome / count-in clicks inside `[nowSec, nowSec + lookaheadSec]`
   * on the monotonic continuous timeline (zero double-clicks or hiccups across loop wraps or first-hit).
   * `outputLatencySec` shifts the audio schedule ahead of the compensated visual beat so clicks
   * arrive at the drummer's ears (e.g. Bluetooth) exactly when notes reach the Hit Line.
   */
  collectMetronomeClicks(
    nowSec: number,
    lookaheadSec: number,
    outputLatencySec = 0,
  ): WaitMetronomeClick[] {
    if (
      this._status === "briefing" ||
      this._status === "finished" ||
      this._status === "armed" ||
      this._status === "ready" ||
      this._status === "waiting"
    ) {
      return [];
    }

    const secPerBeat = 60 / this._bpm;
    const clicks: WaitMetronomeClick[] = [];
    const baseBeat = this._continuousBeat + outputLatencySec / secPerBeat;
    const horizonBeat = baseBeat + lookaheadSec / secPerBeat;

    if (this._status === "counting_in") {
      for (const click of this._countInQueue) {
        if (click.scheduled) continue;
        if (click.beat <= horizonBeat + 1e-6) {
          click.scheduled = true;
          const whenSec = Math.max(nowSec, nowSec + (click.beat - baseBeat) * secPerBeat);
          clicks.push({ whenSec, accent: click.accent, beat: click.beat });
        }
      }
      if (!this._metronome || horizonBeat < -1e-6) return clicks;
    } else if (!this._metronome) {
      return [];
    }

    this.materializeThrough(this.cycleForBeat(Math.max(0, horizonBeat)) + 1);

    // In Junto mode, do not schedule clicks past an upcoming unjudged instance that could freeze playhead.
    let stopBeat = Number.POSITIVE_INFINITY;
    if (this._chordMode === "together") {
      for (const inst of this._windowInstances) {
        if (inst.step.required.length === 0 || inst.judged) continue;
        if (this.isListenCycle(inst.cycle)) continue;
        if (inst.instanceId === this._initialChordGraceInstanceId) continue;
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
      const stride = this.cycleStrideBeats;
      const localBeat = ((this._nextMetroBeat % stride) + stride) % stride;
      const accent =
        localBeat < this.passageTotalBeats
          ? localBeat % this.passage.beatsPerBar === 0
          : localBeat === this.passageTotalBeats;
      clicks.push({ whenSec, accent, beat: this._nextMetroBeat });
      this._nextMetroBeat += 1;
    }

    return clicks;
  }

  /**
   * Collect upcoming guide drum hits inside `[nowSec, nowSec + lookaheadSec]` on the
   * AudioContext timeline — during Call-and-Response `listen` cycles, or during play cycles
   * whenever `guideAudio` is enabled by the Wait Mode sound toggle.
   */
  collectGuideHits(
    nowSec: number,
    lookaheadSec: number,
    outputLatencySec = 0,
  ): WaitGuideHit[] {
    if (!this._callResponse && !this._guideAudio) return [];
    if (this._status !== "playing" && this._status !== "counting_in") return [];

    const secPerBeat = 60 / this._bpm;
    const baseBeat = this._continuousBeat + outputLatencySec / secPerBeat;
    const horizonBeat = baseBeat + lookaheadSec / secPerBeat;
    if (horizonBeat < -1e-6) return [];

    this.materializeThrough(this.cycleForBeat(Math.max(0, horizonBeat)) + 1);
    const maxCycle = this.maxActiveCycle();
    const hits: WaitGuideHit[] = [];

    for (const inst of this._windowInstances) {
      if (inst.cycle >= maxCycle) continue;
      const isListen = this.isListenCycle(inst.cycle);
      const shouldVoice = (this._callResponse && isListen) || (this._guideAudio && !isListen);
      if (!shouldVoice) continue;
      if (inst.guideScheduled) continue;
      if (inst.absBeat < baseBeat - 0.12) {
        inst.guideScheduled = true;
        continue;
      }
      if (inst.absBeat > horizonBeat + 1e-6) break;
      inst.guideScheduled = true;
      const whenSec = Math.max(nowSec, nowSec + (inst.absBeat - baseBeat) * secPerBeat);
      for (const note of inst.step.notes) {
        if (!note.required) continue;
        hits.push({
          whenSec,
          piece: note.piece,
          vel: note.vel,
          flam: note.graceHand != null,
        });
      }
    }

    return hits;
  }

  /** Snapshot for React UI updates (only needs to be pushed when `revision` changes). */
  snapshot(): WaitSnapshot {
    const proj = this.projectBeat(this._continuousBeat);
    const page = this._pages[proj.pageIndex] ?? this._pages[0];
    const waitingInst = this._waitingInstanceId
      ? this._instanceById.get(this._waitingInstanceId) ?? null
      : null;
    const armedInst =
      this._status === "armed" && this._armedInstanceId
        ? this._instanceById.get(this._armedInstanceId) ?? null
        : null;

    const satisfiedPieces: PieceId[] = [];
    const pendingPieces: PieceId[] = [];
    if (waitingInst) {
      for (const piece of waitingInst.step.required) {
        if (waitingInst.partialHits.has(piece)) satisfiedPieces.push(piece);
        else pendingPieces.push(piece);
      }
    } else if (armedInst) {
      pendingPieces.push(...armedInst.step.required);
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
      startMode: this._startMode,
      countInStyle: this._countInStyle,
      countInLabel: this._countInLabel,
      pageIndex: proj.pageIndex,
      pageCount: this._pages.length,
      playheadBeat: proj.pageBeat,
      continuousBeat: this._continuousBeat,
      continuousTimeSec: this.continuousTimeSec,
      cycleIndex: proj.cycle,
      bpm: this._bpm,
      difficulty: this._difficulty,
      chordMode: this._chordMode,
      hitWindowPreset: this._hitWindowPreset,
      metronome: this._metronome,
      guideAudio: this._guideAudio,
      callResponse: this._callResponse,
      callResponsePause: this._callResponsePause,
      callPhase: this.callPhase,
      callPauseBeatsLeft: this.callPauseBeatsLeft,
      callNextTurn: this.callNextTurn,
      waitingStepId: waitingInst ? waitingInst.step.id : null,
      armedPieces: armedInst ? [...armedInst.step.required] : [],
      armedWrongPiece: this._armedWrongPiece,
      armedHintSeq: this._armedHintSeq,
      pendingPieces,
      satisfiedPieces,
      completedStepIds,
      missedStepIds,
      stepJudgments,
      lastJudgment: this._lastJudgment,
      lastDeltaMs: this._lastDeltaMs,
      judgmentSeq: this._judgmentSeq,
      lastOutOfWindowHint: this._lastHint,
      completedPasses: this._completedPasses,
      lastPassReport: this._lastPassReport,
      challenge: this.buildChallengeProgress(),
      challengeResult: this._challengeResult,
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
    return Math.floor(beat / this.cycleStrideBeats);
  }

  private projectBeat(continuousBeat: number): {
    cycle: number;
    localPassageBeat: number;
    pageIndex: number;
    pageBeat: number;
  } {
    const safe = Math.max(0, continuousBeat);
    const stride = this.cycleStrideBeats;
    const cycle = this.cycleForBeat(safe);
    const localPassageBeat = Math.min(this.passageTotalBeats, safe - cycle * stride);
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

  private enterCountIn(nowSec: number, outputLatencySec = 0) {
    const span = countInSpanBeats(this.passage.beatsPerBar, this._countInStyle);
    const clicks = countInClicks(this.passage.beatsPerBar, this._countInStyle);
    const secPerBeat = 60 / this._bpm;
    const leadLatencyBeats = outputLatencySec > 0 ? outputLatencySec / secPerBeat : 0;
    this._waitingInstanceId = null;
    this._waitingExpectedSec = null;
    this._armedInstanceId = null;
    this._armedWrongPiece = null;
    this._initialChordGraceInstanceId = null;
    this._initialChordAnchorSec = null;
    this._continuousBeat = -span - leadLatencyBeats;
    this.resetWindowState();
    this._status = "counting_in";
    this._lastTickSec = nowSec;
    this._anchorAudioTimeSec = nowSec + (span + leadLatencyBeats) * secPerBeat;
    this._countInQueue = clicks.map((c) => ({
      beat: c.beat - span,
      label: c.label,
      accent: c.accent,
      scheduled: false,
    }));
    this._countInLabel = this.resolveCountInLabel(this._continuousBeat);
    this._nextMetroBeat = 0;
  }

  private enterArmed(nowSec?: number) {
    this._waitingInstanceId = null;
    this._waitingExpectedSec = null;
    this._armedWrongPiece = null;
    this._initialChordGraceInstanceId = null;
    this._initialChordAnchorSec = null;
    this._countInQueue = [];
    this._countInLabel = null;
    this._anchorAudioTimeSec = null;
    this._continuousBeat = 0;
    this.resetWindowState();

    const first = this.findFirstRequiredInstance(0);
    if (!first) {
      // No active required pieces (e.g. all muted): start playing freely so transport never locks up.
      this._armedInstanceId = null;
      this._status = "playing";
      this._lastTickSec = nowSec ?? null;
      this._nextMetroBeat = 0;
      return;
    }

    const cycle0 = this._cycles.get(0);
    if (cycle0) {
      for (const inst of cycle0) {
        if (inst.absBeat < first.absBeat - 1e-6) {
          inst.judged = true;
        }
      }
    }
    this._status = "armed";
    this._armedInstanceId = first.instanceId;
    this._continuousBeat = first.absBeat;
    this._lastTickSec = null;
    this._nextMetroBeat = Math.floor(first.absBeat + 1e-6) + 1;
  }

  private findFirstRequiredInstance(cycle: number): WaitStepInstance | null {
    if (!this._cycles.has(cycle)) {
      this.materializeCycle(cycle);
      this.rebuildWindowIndex();
    }
    const list = this._cycles.get(cycle);
    if (!list) return null;
    for (const inst of list) {
      if (inst.step.required.length > 0 && !inst.judged) return inst;
    }
    return null;
  }

  private resolveCountInLabel(beat: number): string | null {
    if (this._countInQueue.length === 0 || beat >= 0) return null;
    let label: string | null = null;
    for (const click of this._countInQueue) {
      if (click.beat <= beat + 1e-4) label = click.label;
      else break;
    }
    return label;
  }

  private materializeCycle(cycle: number) {
    const baseBeat = cycle * this.cycleStrideBeats;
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
        guideScheduled: false,
        partialHits: new Map(),
        pieceJudgments: new Map(),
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
    const listen = this.isListenCycle(cycle);
    if (instances) {
      for (const inst of instances) {
        if (!listen && inst.step.required.length > 0 && !inst.judged) {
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

  private resetSessionCounters() {
    this._completedPasses = 0;
    this._lastPassReport = null;
    this._sessionPerfect = 0;
    this._sessionGood = 0;
    this._sessionPoor = 0;
    this._sessionMiss = 0;
    this._sessionWrongHits = 0;
    this._sessionDeltaSumMs = 0;
    this._sessionDeltaCount = 0;
    this._sessionHitDeltasMs = [];
    this._combo = 0;
    this._maxCombo = 0;
    this._challengeResult = null;
  }

  private buildChallengeProgress(): WaitChallengeProgress {
    const requiredPerCycle = this._allSteps.reduce(
      (sum, step) => sum + (step.required.length > 0 ? 1 : 0),
      0,
    );
    const totalJudged =
      this._sessionPerfect + this._sessionGood + this._sessionPoor + this._sessionMiss;
    const accuracy = computeWaitPassAccuracy({
      perfect: this._sessionPerfect,
      good: this._sessionGood,
      poor: this._sessionPoor,
      miss: this._sessionMiss,
    });
    const stars = starsFor(accuracy, totalJudged);
    const platinum = isPlatinumAccuracy(accuracy, totalJudged, this._sessionMiss);
    const timing = computeTimingStats(this._sessionHitDeltasMs);
    const averageMs =
      timing.sampleCount > 0
        ? timing.avgOffsetMs
        : this._sessionDeltaCount > 0
          ? Math.round(this._sessionDeltaSumMs / this._sessionDeltaCount)
          : 0;
    return {
      targetCycles: this._targetCycles,
      completedCycles: this._completedPasses,
      judgedSteps: totalJudged,
      totalGoalSteps: this._targetCycles != null ? requiredPerCycle * this._targetCycles : null,
      perfect: this._sessionPerfect,
      good: this._sessionGood,
      poor: this._sessionPoor,
      miss: this._sessionMiss,
      wrongHits: this._sessionWrongHits,
      combo: this._combo,
      maxCombo: this._maxCombo,
      accuracy,
      stars,
      platinum,
      averageMs,
      jitterMs: timing.jitterMs,
      tendency: timing.tendency,
      hitDeltasMs: [...this._sessionHitDeltasMs],
    };
  }

  /**
   * True when an active unjudged Wait Mode step inside the hit window requires `piece`.
   * Used by `InputHub` so the anti-crosstalk filter never drops a legitimate chord note in Learn/Train.
   */
  hasExpectedPieceInWindow(piece: PieceId): boolean {
    if (this._status !== "playing" && this._status !== "waiting" && this._status !== "armed") {
      return false;
    }
    const beatsPerSec = Math.max(0.25, this._bpm / 60);
    const windowBeatsSpan = (getHitWindows(this._hitWindowPreset).poorMs / 1000) * beatsPerSec * 1.1;
    const currentBeat = this._continuousBeat;
    for (const inst of this._windowInstances) {
      if (inst.judged || inst.step.required.length === 0) continue;
      if (this.isListenCycle(inst.cycle)) continue;
      if (!inst.step.required.includes(piece)) continue;
      if (this._status === "waiting" && inst.instanceId === this._waitingInstanceId) return true;
      if (Math.abs(inst.absBeat - currentBeat) <= windowBeatsSpan) return true;
    }
    return false;
  }

  /** Pieces expected at `stepId` (or near current continuous beat) for diagnostic hit traces. */
  expectedPiecesForStep(stepId: number | null): PieceId[] {
    if (stepId != null) {
      const found = this._windowInstances.find((inst) => inst.step.id === stepId);
      if (found) return [...found.step.required];
    }
    let best: WaitStepInstance | null = null;
    let bestDist = Infinity;
    for (const inst of this._windowInstances) {
      if (inst.judged || inst.step.required.length === 0) continue;
      const dist = Math.abs(inst.absBeat - this._continuousBeat);
      if (dist < bestDist) {
        bestDist = dist;
        best = inst;
      }
    }
    return best ? [...best.step.required] : [];
  }

  private finalizeInstance(inst: WaitStepInstance, judgment: Judgment, deltaMs: number) {
    if (inst.judged) return;
    const tracingMiss = judgment === "miss" && hitTrace.isRecording() && !this.isListenCycle(inst.cycle);
    const missedPieces = tracingMiss
      ? inst.step.required.filter((p) => !inst.pieceJudgments.has(p) && !inst.partialHits.has(p))
      : [];
    inst.judged = true;
    inst.judgment = judgment;
    const roundedDelta = Number.isFinite(deltaMs) ? Math.round(deltaMs) : 0;
    for (const piece of inst.step.required) {
      if (!inst.pieceJudgments.has(piece)) {
        inst.pieceJudgments.set(piece, { judgment, deltaMs: roundedDelta });
      }
    }
    inst.partialHits.clear();
    if (tracingMiss && missedPieces.length > 0) {
      const wallNow = typeof performance !== "undefined" ? performance.now() : Date.now();
      const lateMs = Number.isFinite(deltaMs) && deltaMs > 0 ? deltaMs : 0;
      for (const piece of missedPieces) {
        hitTrace.recordNoteMissed({
          wallMs: wallNow,
          noteExpectedWallMs: wallNow - lateMs,
          audioSec: this._lastTickSec,
          effectiveBeat: this._continuousBeat,
          noteId: `${inst.instanceId}:${piece}`,
          piece,
          beat: inst.absBeat,
          expectedChordPieces: inst.step.required,
        });
      }
    }

    const stats = this.statsForCycle(inst.cycle);
    if (judgment === "perfect") stats.perfect += 1;
    else if (judgment === "good") stats.good += 1;
    else if (judgment === "poor") stats.poor += 1;
    else stats.miss += 1;

    if (judgment !== "miss" && Number.isFinite(deltaMs)) {
      stats.deltaSumMs += deltaMs;
      stats.deltaCount += 1;
      stats.hitDeltasMs.push(deltaMs);
    }

    if (!this.isListenCycle(inst.cycle) && inst.cycle < this.maxActiveCycle()) {
      if (judgment === "perfect") this._sessionPerfect += 1;
      else if (judgment === "good") this._sessionGood += 1;
      else if (judgment === "poor") this._sessionPoor += 1;
      else this._sessionMiss += 1;

      if (judgment === "miss") {
        this._combo = 0;
      } else {
        this._combo += 1;
        if (this._combo > this._maxCombo) this._maxCombo = this._combo;
        if (Number.isFinite(deltaMs)) {
          this._sessionDeltaSumMs += deltaMs;
          this._sessionDeltaCount += 1;
          this._sessionHitDeltasMs.push(deltaMs);
        }
      }
    }

    this._lastJudgment = judgment;
    this._lastDeltaMs = roundedDelta;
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
    // Wait until the continuous timeline has crossed the end of `cycle`'s musical span.
    const cycleEndBeat = cycle * this.cycleStrideBeats + this.passageTotalBeats;
    if (this._continuousBeat < cycleEndBeat - 1e-6) return false;

    if (this.isListenCycle(cycle)) {
      stats.reported = true;
      return false;
    }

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
    const timing = computeTimingStats(stats.hitDeltasMs);
    const averageMs =
      timing.sampleCount > 0
        ? timing.avgOffsetMs
        : stats.deltaCount > 0
          ? Math.round(stats.deltaSumMs / stats.deltaCount)
          : 0;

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
      jitterMs: timing.jitterMs,
    };

    if (this._targetCycles != null && this._completedPasses >= this._targetCycles) {
      this._challengeResult = this.buildChallengeProgress();
      this._status = "finished";
      this._waitingInstanceId = null;
      this._waitingExpectedSec = null;
      this._armedInstanceId = null;
      this._initialChordGraceInstanceId = null;
      this._initialChordAnchorSec = null;
      this._lastTickSec = null;
    }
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

  private recordOutOfWindowHint(
    kind: WaitOutOfWindowHintKind,
    label: string,
    deltaMs: number | null,
    piece: PieceId,
  ): WaitOutOfWindowHint {
    this._hintSeq += 1;
    const hint: WaitOutOfWindowHint = {
      kind,
      label,
      deltaMs,
      piece,
      seq: this._hintSeq,
    };
    this._lastHint = hint;
    this.bump();
    return hint;
  }

  private buildNoMatchHint(piece: PieceId, nowSec: number): WaitOutOfWindowHint | null {
    if (this._status !== "playing" && this._status !== "counting_in") return null;
    const beatsPerSec = this._bpm / 60;
    const dtSinceTick = this._lastTickSec != null ? Math.max(0, nowSec - this._lastTickSec) : 0;
    const liveBeat = this._continuousBeat + dtSinceTick * beatsPerSec;
    const maxCycle = this.maxActiveCycle();

    let nearestDeltaMs: number | null = null;
    for (const inst of this._windowInstances) {
      if (inst.step.required.length === 0 || inst.judged) continue;
      if (this.isListenCycle(inst.cycle)) continue;
      if (inst.cycle >= maxCycle) continue;
      if (!inst.step.required.includes(piece)) continue;
      const deltaMs = ((liveBeat - inst.absBeat) / beatsPerSec) * 1000;
      if (nearestDeltaMs === null || Math.abs(deltaMs) < Math.abs(nearestDeltaMs)) {
        nearestDeltaMs = deltaMs;
      }
    }

    if (nearestDeltaMs !== null && Math.abs(nearestDeltaMs) <= 1500) {
      const rounded = Math.round(nearestDeltaMs);
      return rounded < 0
        ? this.recordOutOfWindowHint("early", "Cedo", rounded, piece)
        : this.recordOutOfWindowHint("late", "Tarde", rounded, piece);
    }
    return this.recordOutOfWindowHint("outside", "Fora", null, piece);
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
    if (this._status !== "playing" && this._status !== "counting_in") return null;

    const beatsPerSec = this._bpm / 60;
    const dtSinceTick = this._lastTickSec != null ? Math.max(0, nowSec - this._lastTickSec) : 0;
    const liveBeat = this._continuousBeat + dtSinceTick * beatsPerSec;
    const poorMs = getHitWindows(this._hitWindowPreset).poorMs;

    this.materializeThrough(this.cycleForBeat(Math.max(0, liveBeat)) + 1);

    // Chronological matching: select the EARLIEST unjudged instance of `piece` inside
    // `[-poorMs, +poorMs]` so fast flams, drags, and double strokes never consume note #2
    // while leaving note #1 orphaned.
    let firstMatching: { instance: WaitStepInstance; deltaMs: number } | null = null;
    let bestAny: { instance: WaitStepInstance; deltaMs: number } | null = null;

    const maxCycle = this.maxActiveCycle();
    for (const inst of this._windowInstances) {
      if (inst.step.required.length === 0 || inst.judged) continue;
      if (this.isListenCycle(inst.cycle)) continue;
      if (inst.cycle >= maxCycle) continue;
      // deltaMs < 0 when early (liveBeat < inst.absBeat), > 0 when late (liveBeat > inst.absBeat).
      const deltaMs = ((liveBeat - inst.absBeat) / beatsPerSec) * 1000;
      if (deltaMs < -poorMs) break;
      if (deltaMs > poorMs) continue;

      const candidate = { instance: inst, deltaMs };
      if (!bestAny || Math.abs(deltaMs) < Math.abs(bestAny.deltaMs) - 1e-4) {
        bestAny = candidate;
      }
      const alreadyHasPiece = inst.partialHits.has(piece);
      if (!firstMatching && inst.step.required.includes(piece) && !alreadyHasPiece) {
        firstMatching = candidate;
      }
    }

    // During count-in, ignore stray hits that aren't early downbeat strikes on a matching piece.
    if (this._status === "counting_in") {
      return firstMatching;
    }

    const chosen = firstMatching ?? bestAny;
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

  private reconcileArmedOrWait(nowSec?: number) {
    if (this._status === "armed") {
      const first = this.findFirstRequiredInstance(0);
      if (!first) {
        this._armedInstanceId = null;
        this._status = "playing";
        this._lastTickSec = nowSec ?? null;
        this._continuousBeat = 0;
        this._nextMetroBeat = 0;
      } else {
        this._armedInstanceId = first.instanceId;
        this._continuousBeat = first.absBeat;
        this._nextMetroBeat = Math.floor(first.absBeat + 1e-6) + 1;
      }
      return;
    }
    if ((this._status === "ready" || this._status === "briefing") && this._startMode === "first-hit") {
      const first = this.findFirstRequiredInstance(0);
      this._continuousBeat = first ? first.absBeat : 0;
      return;
    }
    this.reconcileWaitState(nowSec);
  }

  private reconcileWaitState(nowSec?: number) {
    if (this._status !== "waiting" || this._waitingInstanceId == null) return;
    const inst = this._instanceById.get(this._waitingInstanceId);
    const t = nowSec ?? this._lastTickSec ?? 0;
    if (!inst || inst.step.required.length === 0 || this.isInstanceSatisfied(inst, t)) {
      if (inst && inst.step.required.length > 0) {
        const expectedSec = this._waitingExpectedSec ?? t;
        const deltaMs = (t - expectedSec) * 1000;
        const raw = classifyHitDelta(deltaMs, this._hitWindowPreset);
        this.finalizeInstance(inst, raw === "miss" ? "poor" : raw, deltaMs);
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
const EMPTY_PIECE_LIST: readonly PieceId[] = [];

export function clampWaitBpm(value: number): number {
  if (!Number.isFinite(value)) return 120;
  return Math.max(20, Math.min(300, Math.round(value)));
}
