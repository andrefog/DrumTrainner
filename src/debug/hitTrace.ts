import type { InputSource } from "../input/hitAudio";
import type { PieceId } from "../types/score";

export const DEFAULT_TRACE_CAPACITY = 400;
const RAW_LOOKBACK_CAPACITY = 80;
export const MISSED_NEARBY_WINDOW_MS = 200;

export type TraceMode = "play" | "learn" | "train";

export type TraceBlockStage =
  | null
  | "minVelocity"
  | "crosstalk"
  | "debounce"
  | "unmapped"
  | "disabledPiece";

export type TraceVerdict = "perfect" | "good" | "bad" | "miss" | "no_match" | null;

export type TraceFilterDetail = {
  strongPiece?: PieceId;
  strongVel?: number;
  dtMs?: number;
  ratio?: number;
  debounceMs?: number;
  minVelocity?: number;
  sinceHatMs?: number;
  pedalMinVel?: number;
  crosstalkReason?: "crosstalk" | "hihat_pedal";
};

export type TraceContextInfo = {
  songTitle: string;
  bpm: number;
  mode: TraceMode;
  outputLatencyMs: number;
  crosstalkEnabled: boolean;
  minVelocity: number;
  debounceMs: number;
};

export type TraceNearbyRawInput = {
  seq: number;
  wallMs: number;
  dtFromNoteMs: number;
  source: InputSource;
  rawStatus: number | null;
  rawNote: number | null;
  velocity: number;
  channel: number | null;
  mappedPiece: PieceId | null;
  stageBlocked: TraceBlockStage;
  filterDetail: TraceFilterDetail | null;
};

export type TraceInputEvent = {
  type: "INPUT";
  seq: number;
  wallMs: number;
  audioSec: number | null;
  effectiveBeat: number | null;
  songTitle: string;
  mode: TraceMode;
  outputLatencyMs: number;
  source: InputSource;
  rawStatus: number | null;
  rawNote: number | null;
  velocity: number;
  channel: number | null;
  mappedPiece: PieceId | null;
  stageBlocked: TraceBlockStage;
  filterDetail: TraceFilterDetail | null;
  crosstalkBypassed: boolean;
  verdict: TraceVerdict;
  deltaMs: number | null;
  matchedNoteId: number | string | null;
  expectedAtBeat: PieceId[];
  rejectReason: string | null;
};

export type TraceNoteMissedEvent = {
  type: "NOTE_MISSED";
  seq: number;
  wallMs: number;
  audioSec: number | null;
  effectiveBeat: number | null;
  songTitle: string;
  mode: TraceMode;
  outputLatencyMs: number;
  noteId: number | string;
  piece: PieceId;
  beat: number;
  expectedChordPieces: PieceId[];
  nearbyRawInputs: TraceNearbyRawInput[];
};

export type HitTraceEvent = TraceInputEvent | TraceNoteMissedEvent;

export type HitTraceCounters = {
  totalInputs: number;
  passedInputs: number;
  blockedMinVelocity: number;
  blockedCrosstalk: number;
  blockedDebounce: number;
  blockedUnmapped: number;
  blockedDisabledPiece: number;
  crosstalkBypassed: number;
  verdictPerfect: number;
  verdictGood: number;
  verdictBad: number;
  verdictMiss: number;
  verdictNoMatch: number;
  notesMissed: number;
};

export type HitTraceSnapshot = {
  enabled: boolean;
  recording: boolean;
  eventCount: number;
  droppedCount: number;
  capacity: number;
  counters: HitTraceCounters;
  startedAtIso: string | null;
};

type RawInputRecord = {
  seq: number;
  wallMs: number;
  source: InputSource;
  rawStatus: number | null;
  rawNote: number | null;
  velocity: number;
  channel: number | null;
  mappedPiece: PieceId | null;
  stageBlocked: TraceBlockStage;
  filterDetail: TraceFilterDetail | null;
};

const DEFAULT_CONTEXT: TraceContextInfo = {
  songTitle: "",
  bpm: 120,
  mode: "play",
  outputLatencyMs: 0,
  crosstalkEnabled: true,
  minVelocity: 10,
  debounceMs: 25,
};

function emptyCounters(): HitTraceCounters {
  return {
    totalInputs: 0,
    passedInputs: 0,
    blockedMinVelocity: 0,
    blockedCrosstalk: 0,
    blockedDebounce: 0,
    blockedUnmapped: 0,
    blockedDisabledPiece: 0,
    crosstalkBypassed: 0,
    verdictPerfect: 0,
    verdictGood: 0,
    verdictBad: 0,
    verdictMiss: 0,
    verdictNoMatch: 0,
    notesMissed: 0,
  };
}

/**
 * Lightweight in-memory ring-buffer trace recorder for MIDI -> Filter -> Judgment diagnostics.
 * Near-zero overhead when stopped (single boolean check), safe inside 60fps/MIDI hot paths.
 */
export class HitTraceRecorder {
  private readonly capacity: number;
  private buffer: (HitTraceEvent | undefined)[];
  private writeIdx = 0;
  private count = 0;
  private dropped = 0;
  private seq = 0;
  private enabled = false;
  private recording = false;
  private startedAtIso: string | null = null;
  private counters: HitTraceCounters = emptyCounters();
  private rawHistory: RawInputRecord[] = [];
  private activeInputEvent: TraceInputEvent | null = null;
  private contextProvider: (() => Partial<TraceContextInfo>) | null = null;
  private listeners = new Set<() => void>();
  private snapshotCache: HitTraceSnapshot;

  constructor(capacity = DEFAULT_TRACE_CAPACITY) {
    this.capacity = Math.max(16, Math.floor(capacity));
    this.buffer = new Array<HitTraceEvent | undefined>(this.capacity);
    this.snapshotCache = this.buildSnapshot();
  }

  setContextProvider(provider: (() => Partial<TraceContextInfo>) | null) {
    this.contextProvider = provider;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  setEnabled(on: boolean) {
    const next = Boolean(on);
    if (this.enabled === next && (next || !this.recording)) return;
    this.enabled = next;
    if (!next) {
      this.recording = false;
      this.activeInputEvent = null;
    }
    this.notify();
  }

  isRecording(): boolean {
    return this.recording;
  }

  start() {
    if (this.recording && this.enabled) return;
    this.enabled = true;
    this.recording = true;
    this.startedAtIso = new Date().toISOString();
    this.notify();
  }

  stop() {
    if (!this.recording) return;
    this.recording = false;
    this.activeInputEvent = null;
    this.notify();
  }

  toggle() {
    if (this.recording) this.stop();
    else this.start();
  }

  clear() {
    this.buffer = new Array<HitTraceEvent | undefined>(this.capacity);
    this.writeIdx = 0;
    this.count = 0;
    this.dropped = 0;
    this.seq = 0;
    this.counters = emptyCounters();
    this.rawHistory = [];
    this.activeInputEvent = null;
    this.startedAtIso = this.recording ? new Date().toISOString() : null;
    this.notify();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): HitTraceSnapshot => {
    return this.snapshotCache;
  };

  /** Begin recording a raw input event (MIDI, keyboard, gamepad, or pointer). */
  recordInput(input: {
    wallMs?: number;
    audioSec?: number | null;
    effectiveBeat?: number | null;
    source: InputSource;
    rawStatus?: number | null;
    rawNote?: number | null;
    velocity: number;
    channel?: number | null;
    mappedPiece: PieceId | null;
    stageBlocked: TraceBlockStage;
    filterDetail?: TraceFilterDetail | null;
    crosstalkBypassed?: boolean;
  }): TraceInputEvent | null {
    if (!this.recording) return null;
    const ctx = this.readContext();
    const wallMs = round2(input.wallMs ?? nowWallMs());
    const seq = ++this.seq;
    const event: TraceInputEvent = {
      type: "INPUT",
      seq,
      wallMs,
      audioSec: input.audioSec != null && Number.isFinite(input.audioSec) ? round3(input.audioSec) : null,
      effectiveBeat:
        input.effectiveBeat != null && Number.isFinite(input.effectiveBeat)
          ? round3(input.effectiveBeat)
          : null,
      songTitle: ctx.songTitle,
      mode: ctx.mode,
      outputLatencyMs: ctx.outputLatencyMs,
      source: input.source,
      rawStatus: input.rawStatus ?? null,
      rawNote: input.rawNote ?? null,
      velocity: input.velocity,
      channel: input.channel ?? null,
      mappedPiece: input.mappedPiece,
      stageBlocked: input.stageBlocked,
      filterDetail: input.filterDetail ?? null,
      crosstalkBypassed: Boolean(input.crosstalkBypassed),
      verdict: null,
      deltaMs: null,
      matchedNoteId: null,
      expectedAtBeat: [],
      rejectReason: null,
    };

    this.counters.totalInputs += 1;
    if (event.crosstalkBypassed) this.counters.crosstalkBypassed += 1;
    if (event.stageBlocked === null) {
      this.counters.passedInputs += 1;
    } else {
      this.incrementBlockCounter(event.stageBlocked);
    }

    this.pushRawHistory({
      seq,
      wallMs,
      source: event.source,
      rawStatus: event.rawStatus,
      rawNote: event.rawNote,
      velocity: event.velocity,
      channel: event.channel,
      mappedPiece: event.mappedPiece,
      stageBlocked: event.stageBlocked,
      filterDetail: event.filterDetail,
    });

    this.pushEvent(event);
    this.activeInputEvent = event.stageBlocked === null ? event : null;
    this.notify();
    return event;
  }

  /**
   * Update the currently in-flight input event when a downstream stage blocks it
   * (e.g. `debounce` in `InputHub.emit` or `disabledPiece` in `HitJudge.registerInput`).
   */
  markActiveInputBlocked(stage: Exclude<TraceBlockStage, null>, detail?: TraceFilterDetail | null) {
    if (!this.recording || !this.activeInputEvent) return;
    const ev = this.activeInputEvent;
    if (ev.stageBlocked === null) {
      this.counters.passedInputs = Math.max(0, this.counters.passedInputs - 1);
      this.incrementBlockCounter(stage);
    }
    ev.stageBlocked = stage;
    if (detail) ev.filterDetail = detail;
    const raw = this.rawHistory[this.rawHistory.length - 1];
    if (raw && raw.seq === ev.seq) {
      raw.stageBlocked = stage;
      if (detail) raw.filterDetail = detail;
    }
    this.activeInputEvent = null;
    this.notify();
  }

  /**
   * Attach judgment results from `HitJudge` or `WaitModeEngine` onto the current in-flight input.
   * If a direct input bypassed `InputHub._onMidi` (e.g. test/touch pad), creates an INPUT entry cleanly.
   */
  annotateJudgment(input: {
    piece: PieceId;
    velocity?: number;
    source?: InputSource;
    audioSec?: number | null;
    effectiveBeat?: number | null;
    verdict: TraceVerdict;
    deltaMs?: number | null;
    matchedNoteId?: number | string | null;
    expectedAtBeat?: readonly PieceId[];
    rejectReason?: string | null;
  }) {
    if (!this.recording) return;
    let ev = this.activeInputEvent;
    if (!ev || ev.mappedPiece !== input.piece) {
      ev = this.recordInput({
        source: input.source ?? "pointer",
        velocity: input.velocity ?? 100,
        mappedPiece: input.piece,
        stageBlocked: null,
        audioSec: input.audioSec,
        effectiveBeat: input.effectiveBeat,
      });
      if (!ev) return;
    }
    if (input.audioSec != null && Number.isFinite(input.audioSec)) ev.audioSec = round3(input.audioSec);
    if (input.effectiveBeat != null && Number.isFinite(input.effectiveBeat)) {
      ev.effectiveBeat = round3(input.effectiveBeat);
    }
    ev.verdict = input.verdict;
    ev.deltaMs = input.deltaMs != null && Number.isFinite(input.deltaMs) ? Math.round(input.deltaMs) : null;
    ev.matchedNoteId = input.matchedNoteId ?? null;
    ev.expectedAtBeat = input.expectedAtBeat ? [...input.expectedAtBeat] : [];
    ev.rejectReason = input.rejectReason ?? null;

    switch (input.verdict) {
      case "perfect":
        this.counters.verdictPerfect += 1;
        break;
      case "good":
        this.counters.verdictGood += 1;
        break;
      case "bad":
        this.counters.verdictBad += 1;
        break;
      case "miss":
        this.counters.verdictMiss += 1;
        break;
      case "no_match":
        this.counters.verdictNoMatch += 1;
        break;
    }
    this.activeInputEvent = null;
    this.notify();
  }

  /**
   * Record an expired chart note as `NOTE_MISSED`, automatically attaching all raw inputs
   * received within `±200 ms` of the note's expected timestamp (`noteExpectedWallMs`).
   */
  recordNoteMissed(input: {
    wallMs?: number;
    /** Estimated wall-clock ms when the note crossed the hit line (`wallNow - lateMs`). */
    noteExpectedWallMs?: number;
    audioSec?: number | null;
    effectiveBeat?: number | null;
    noteId: number | string;
    piece: PieceId;
    beat: number;
    expectedChordPieces: readonly PieceId[];
  }): TraceNoteMissedEvent | null {
    if (!this.recording) return null;
    const ctx = this.readContext();
    const wallMs = round2(input.wallMs ?? nowWallMs());
    const anchorWallMs = input.noteExpectedWallMs ?? wallMs;
    const nearbyRawInputs: TraceNearbyRawInput[] = [];

    for (const raw of this.rawHistory) {
      const dt = raw.wallMs - anchorWallMs;
      if (Math.abs(dt) <= MISSED_NEARBY_WINDOW_MS) {
        nearbyRawInputs.push({
          seq: raw.seq,
          wallMs: raw.wallMs,
          dtFromNoteMs: Math.round(dt),
          source: raw.source,
          rawStatus: raw.rawStatus,
          rawNote: raw.rawNote,
          velocity: raw.velocity,
          channel: raw.channel,
          mappedPiece: raw.mappedPiece,
          stageBlocked: raw.stageBlocked,
          filterDetail: raw.filterDetail,
        });
      }
    }

    const event: TraceNoteMissedEvent = {
      type: "NOTE_MISSED",
      seq: ++this.seq,
      wallMs,
      audioSec: input.audioSec != null && Number.isFinite(input.audioSec) ? round3(input.audioSec) : null,
      effectiveBeat:
        input.effectiveBeat != null && Number.isFinite(input.effectiveBeat)
          ? round3(input.effectiveBeat)
          : null,
      songTitle: ctx.songTitle,
      mode: ctx.mode,
      outputLatencyMs: ctx.outputLatencyMs,
      noteId: input.noteId,
      piece: input.piece,
      beat: round3(input.beat),
      expectedChordPieces: [...input.expectedChordPieces],
      nearbyRawInputs,
    };

    this.counters.notesMissed += 1;
    this.pushEvent(event);
    this.notify();
    return event;
  }

  /** Ordered list of all events currently retained in the ring buffer (oldest -> newest). */
  getEvents(): HitTraceEvent[] {
    if (this.count === 0) return [];
    const out: HitTraceEvent[] = [];
    const start = this.count < this.capacity ? 0 : this.writeIdx;
    for (let i = 0; i < this.count; i++) {
      const ev = this.buffer[(start + i) % this.capacity];
      if (ev) out.push(ev);
    }
    return out;
  }

  /** Export complete trace payload as a JSON string. */
  exportJson(): string {
    const ctx = this.readContext();
    return JSON.stringify(
      {
        version: 1,
        exportedAt: new Date().toISOString(),
        startedAt: this.startedAtIso,
        context: ctx,
        capacity: this.capacity,
        droppedCount: this.dropped,
        counters: { ...this.counters },
        events: this.getEvents(),
      },
      null,
      2,
    );
  }

  /**
   * Compact chat-ready diagnostic summary:
   * - Header (song, BPM, latency, crosstalk on/off, minVelocity, debounceMs)
   * - Totals (received inputs, blocked per filter, misses)
   * - Last ~25 `BLOCKED` or `NOTE_MISSED` events with nearby raw inputs
   */
  formatSummaryText(maxHighlightEvents = 25): string {
    const ctx = this.readContext();
    const c = this.counters;
    const events = this.getEvents();
    const lines: string[] = [
      "=== DrumTrainner MIDI Trace ===",
      `Música: ${ctx.songTitle || "(sem música)"} | Modo: ${ctx.mode} | BPM: ${Math.round(ctx.bpm)} | Latência: ${ctx.outputLatencyMs} ms`,
      `Filtros: crosstalk=${ctx.crosstalkEnabled ? "ON" : "OFF"} | minVel=${ctx.minVelocity} | debounce=${ctx.debounceMs} ms`,
      `Totais: inputs=${c.totalInputs} (passaram=${c.passedInputs}) | bloqueados: minVel=${c.blockedMinVelocity}, crosstalk=${c.blockedCrosstalk}, debounce=${c.blockedDebounce}, unmapped=${c.blockedUnmapped}, disabled=${c.blockedDisabledPiece} | crosstalkBypass=${c.crosstalkBypassed}`,
      `Julgamento: perfect=${c.verdictPerfect}, good=${c.verdictGood}, bad=${c.verdictBad}, extraMiss=${c.verdictMiss}, noMatch=${c.verdictNoMatch} | NOTE_MISSED=${c.notesMissed} | buffer=${events.length}/${this.capacity} (descartados=${this.dropped})`,
    ];

    const notable = events.filter(
      (ev) =>
        ev.type === "NOTE_MISSED" ||
        ev.stageBlocked != null ||
        ev.verdict === "no_match" ||
        ev.verdict === "miss",
    );
    const tail = notable.slice(-Math.max(1, maxHighlightEvents));

    if (tail.length === 0) {
      lines.push("Eventos críticos (BLOCKED / NOTE_MISSED): nenhum registrado.");
      return lines.join("\n");
    }

    lines.push(`--- Últimos ${tail.length} eventos BLOCKED / NOTE_MISSED / NO_MATCH ---`);
    for (const ev of tail) {
      if (ev.type === "NOTE_MISSED") {
        const chord = ev.expectedChordPieces.length ? `[${ev.expectedChordPieces.join("+")}]` : "[]";
        const nearby =
          ev.nearbyRawInputs.length === 0
            ? "NENHUM MIDI ±200ms"
            : ev.nearbyRawInputs
                .map((r) => {
                  const noteStr = r.rawNote != null ? `n${r.rawNote}` : r.source;
                  const blockStr = r.stageBlocked ? ` BLOCKED:${r.stageBlocked}` : "";
                  const dtSign = r.dtFromNoteMs >= 0 ? `+${r.dtFromNoteMs}` : `${r.dtFromNoteMs}`;
                  return `${noteStr}(${r.mappedPiece ?? "?"} v${r.velocity} ${dtSign}ms${blockStr})`;
                })
                .join(", ");
        lines.push(
          `#${ev.seq} NOTE_MISSED piece=${ev.piece} beat=${ev.beat} chord=${chord} | nearby: ${nearby}`,
        );
      } else {
        const rawStr =
          ev.rawNote != null
            ? `midi=${ev.rawNote} ch=${ev.channel ?? "?"} v=${ev.velocity}`
            : `${ev.source} v=${ev.velocity}`;
        const blockStr = ev.stageBlocked ? `BLOCKED:${ev.stageBlocked}` : `VERDICT:${ev.verdict}`;
        const detailStr = formatFilterDetailInline(ev.filterDetail);
        const chordStr = ev.expectedAtBeat.length ? ` exp=[${ev.expectedAtBeat.join("+")}]` : "";
        const deltaStr = ev.deltaMs != null ? ` Δ${ev.deltaMs}ms` : "";
        const reasonStr = ev.rejectReason ? ` (${ev.rejectReason})` : "";
        lines.push(
          `#${ev.seq} ${blockStr} ${rawStr} piece=${ev.mappedPiece ?? "null"} beat=${ev.effectiveBeat ?? "?"}${deltaStr}${chordStr}${detailStr}${reasonStr}`,
        );
      }
    }

    return lines.join("\n");
  }

  private incrementBlockCounter(stage: Exclude<TraceBlockStage, null>) {
    switch (stage) {
      case "minVelocity":
        this.counters.blockedMinVelocity += 1;
        break;
      case "crosstalk":
        this.counters.blockedCrosstalk += 1;
        break;
      case "debounce":
        this.counters.blockedDebounce += 1;
        break;
      case "unmapped":
        this.counters.blockedUnmapped += 1;
        break;
      case "disabledPiece":
        this.counters.blockedDisabledPiece += 1;
        break;
    }
  }

  private pushEvent(event: HitTraceEvent) {
    if (this.count === this.capacity) {
      this.dropped += 1;
    } else {
      this.count += 1;
    }
    this.buffer[this.writeIdx] = event;
    this.writeIdx = (this.writeIdx + 1) % this.capacity;
  }

  private pushRawHistory(record: RawInputRecord) {
    this.rawHistory.push(record);
    if (this.rawHistory.length > RAW_LOOKBACK_CAPACITY) {
      this.rawHistory.shift();
    }
  }

  private readContext(): TraceContextInfo {
    const partial = this.contextProvider?.();
    return { ...DEFAULT_CONTEXT, ...partial };
  }

  private buildSnapshot(): HitTraceSnapshot {
    return {
      enabled: this.enabled,
      recording: this.recording,
      eventCount: this.count,
      droppedCount: this.dropped,
      capacity: this.capacity,
      counters: { ...this.counters },
      startedAtIso: this.startedAtIso,
    };
  }

  private notify() {
    this.snapshotCache = this.buildSnapshot();
    for (const listener of this.listeners) {
      listener();
    }
  }
}

function formatFilterDetailInline(detail: TraceFilterDetail | null): string {
  if (!detail) return "";
  const parts: string[] = [];
  if (detail.strongPiece) parts.push(`strong=${detail.strongPiece}(v${detail.strongVel ?? "?"})`);
  if (detail.dtMs != null) parts.push(`dt=${Math.round(detail.dtMs)}ms`);
  if (detail.ratio != null) parts.push(`ratio=${detail.ratio.toFixed(2)}`);
  if (detail.debounceMs != null) parts.push(`deb=${detail.debounceMs}ms`);
  if (detail.minVelocity != null) parts.push(`minVel=${detail.minVelocity}`);
  if (detail.sinceHatMs != null) parts.push(`sinceHat=${Math.round(detail.sinceHatMs)}ms`);
  return parts.length ? ` {${parts.join(" ")}}` : "";
}

function nowWallMs(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/** Shared app-wide MIDI/Judge trace recorder instance. */
export const hitTrace = new HitTraceRecorder(DEFAULT_TRACE_CAPACITY);
