import type { InputSource } from "../input/hitAudio";
import type { PieceId } from "../types/score";

export const DEFAULT_TRACE_CAPACITY = 2500;
const RAW_LOOKBACK_CAPACITY = 160;
export const MISSED_NEARBY_WINDOW_MS = 250;

export type TraceMode = "play" | "learn" | "train";

export type TraceBlockStage =
  | null
  | "minVelocity"
  | "crosstalk"
  | "debounce"
  | "unmapped"
  | "disabledPiece";

export type TraceVerdict = "perfect" | "good" | "bad" | "miss" | "no_match" | null;

export type TraceNonNoteOnKind = "cc4" | "noteOff" | "other";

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
  isPlaying?: boolean;
};

export type TraceNearbyRawInput = {
  seq: number;
  wallMs: number;
  dtFromNoteMs: number;
  midiEventTimeStamp: number | null;
  callbackLagMs: number | null;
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
  midiEventTimeStamp: number | null;
  callbackLagMs: number | null;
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

export type PieceTraceStats = {
  inputs: number;
  blockedMinVelocity: number;
  blockedDebounce: number;
  blockedCrosstalk: number;
  blockedDisabledPiece: number;
  perfect: number;
  good: number;
  bad: number;
  noMatch: number;
  notesMissed: number;
  medianDeltaMs: number | null;
  meanDeltaMs: number | null;
};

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
  cc4Count: number;
  noteOffCount: number;
  otherMidiCount: number;
  otherMidiByStatus: Record<string, number>;
  multiMessagePackets: number;
  maxPacketBytes: number;
  skippedNotPlaying: number;
};

export type HitTraceSnapshot = {
  enabled: boolean;
  recording: boolean;
  recordOnlyWhilePlaying: boolean;
  eventCount: number;
  droppedCount: number;
  capacity: number;
  counters: HitTraceCounters;
  startedAtIso: string | null;
};

type RawInputRecord = {
  seq: number;
  wallMs: number;
  midiEventTimeStamp: number | null;
  callbackLagMs: number | null;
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
  minVelocity: 4,
  debounceMs: 25,
};

/** Precomputed hex labels (`"0x00"`..`"0xff"`) so export/summary never formats hex in hot paths. */
const HEX_STATUS_LABELS: readonly string[] = Array.from(
  { length: 256 },
  (_, code) => `0x${code.toString(16).padStart(2, "0")}`,
);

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
    cc4Count: 0,
    noteOffCount: 0,
    otherMidiCount: 0,
    otherMidiByStatus: {},
    multiMessagePackets: 0,
    maxPacketBytes: 0,
    skippedNotPlaying: 0,
  };
}

function emptyPieceStats(): PieceTraceStats {
  return {
    inputs: 0,
    blockedMinVelocity: 0,
    blockedDebounce: 0,
    blockedCrosstalk: 0,
    blockedDisabledPiece: 0,
    perfect: 0,
    good: 0,
    bad: 0,
    noMatch: 0,
    notesMissed: 0,
    medianDeltaMs: null,
    meanDeltaMs: null,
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
  private recordOnlyWhilePlaying = true;
  private startedAtIso: string | null = null;
  private counters: HitTraceCounters = emptyCounters();
  /** Flat zero-allocation status histogram for `otherMidiCount` (indexed by byte 0..255). */
  private otherMidiByStatusCode = new Uint32Array(256);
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

  isRecordOnlyWhilePlaying(): boolean {
    return this.recordOnlyWhilePlaying;
  }

  setRecordOnlyWhilePlaying(on: boolean) {
    const next = Boolean(on);
    if (this.recordOnlyWhilePlaying === next) return;
    this.recordOnlyWhilePlaying = next;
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
    this.otherMidiByStatusCode.fill(0);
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

  /**
   * Count non-NoteOn MIDI traffic (hi-hat pedal CC4, NoteOff, Active Sensing, Clock, Aftertouch)
   * without allocating strings/objects or triggering UI re-renders on high-frequency streams.
   */
  recordNonNoteOnMidi(kind: TraceNonNoteOnKind, isPlaying?: boolean, statusByte?: number) {
    if (!this.recording) return;
    const playing = isPlaying ?? this.readContext().isPlaying ?? true;
    if (this.recordOnlyWhilePlaying && !playing) return;
    if (kind === "cc4") this.counters.cc4Count += 1;
    else if (kind === "noteOff") this.counters.noteOffCount += 1;
    else {
      this.counters.otherMidiCount += 1;
      if (statusByte !== undefined) {
        this.otherMidiByStatusCode[statusByte & 0xff] += 1;
      }
    }
  }

  /**
   * Track packet size and multi-message packet frequency (zero allocations).
   * Only notifies subscribers on rare multi-message packets, never on 1-byte real-time streams.
   */
  recordMidiPacketMeta(byteLength: number, messageCount: number, isPlaying?: boolean) {
    if (!this.recording) return;
    const playing = isPlaying ?? this.readContext().isPlaying ?? true;
    if (this.recordOnlyWhilePlaying && !playing) return;
    if (byteLength > this.counters.maxPacketBytes) {
      this.counters.maxPacketBytes = byteLength;
    }
    if (byteLength > 3 || messageCount > 1) {
      this.counters.multiMessagePackets += 1;
      this.notify();
    }
  }

  /** Begin recording a raw input event (MIDI, keyboard, gamepad, or pointer). */
  recordInput(input: {
    wallMs?: number;
    midiEventTimeStamp?: number | null;
    callbackLagMs?: number | null;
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
    isPlaying?: boolean;
  }): TraceInputEvent | null {
    if (!this.recording) return null;
    const ctx = this.readContext();
    const playing = input.isPlaying ?? ctx.isPlaying ?? true;
    if (this.recordOnlyWhilePlaying && !playing) {
      this.counters.skippedNotPlaying += 1;
      this.activeInputEvent = null;
      this.notify();
      return null;
    }

    const wallMs = round2(input.wallMs ?? nowWallMs());
    const midiEventTimeStamp =
      input.midiEventTimeStamp != null && Number.isFinite(input.midiEventTimeStamp)
        ? round2(input.midiEventTimeStamp)
        : null;
    const callbackLagMs =
      input.callbackLagMs != null && Number.isFinite(input.callbackLagMs)
        ? round2(input.callbackLagMs)
        : null;
    const seq = ++this.seq;
    const event: TraceInputEvent = {
      type: "INPUT",
      seq,
      wallMs,
      midiEventTimeStamp,
      callbackLagMs,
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
      midiEventTimeStamp,
      callbackLagMs,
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
    isPlaying?: boolean;
  }) {
    if (!this.recording) return;
    if (
      this.recordOnlyWhilePlaying &&
      (input.isPlaying === false ||
        input.rejectReason === "not_playing" ||
        input.rejectReason === "paused")
    ) {
      this.activeInputEvent = null;
      return;
    }

    let ev = this.activeInputEvent;
    if (!ev || ev.mappedPiece !== input.piece) {
      ev = this.recordInput({
        source: input.source ?? "pointer",
        velocity: input.velocity ?? 100,
        mappedPiece: input.piece,
        stageBlocked: null,
        audioSec: input.audioSec,
        effectiveBeat: input.effectiveBeat,
        isPlaying: input.isPlaying,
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
   * received within `±250 ms` of the note's expected timestamp (`noteExpectedWallMs`).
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
          midiEventTimeStamp: raw.midiEventTimeStamp,
          callbackLagMs: raw.callbackLagMs,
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

  /** Aggregate per-piece diagnostics from the retained trace events. */
  computeByPieceStats(events: readonly HitTraceEvent[] = this.getEvents()): Record<string, PieceTraceStats> {
    const acc = new Map<string, { stats: PieceTraceStats; deltas: number[] }>();
    const ensure = (key: string) => {
      let bucket = acc.get(key);
      if (!bucket) {
        bucket = { stats: emptyPieceStats(), deltas: [] };
        acc.set(key, bucket);
      }
      return bucket;
    };

    for (const ev of events) {
      if (ev.type === "NOTE_MISSED") {
        ensure(ev.piece).stats.notesMissed += 1;
        continue;
      }
      const key = ev.mappedPiece ?? "unmapped";
      const bucket = ensure(key);
      const s = bucket.stats;
      s.inputs += 1;
      if (ev.stageBlocked === "minVelocity") s.blockedMinVelocity += 1;
      else if (ev.stageBlocked === "debounce") s.blockedDebounce += 1;
      else if (ev.stageBlocked === "crosstalk") s.blockedCrosstalk += 1;
      else if (ev.stageBlocked === "disabledPiece") s.blockedDisabledPiece += 1;

      if (ev.verdict === "perfect") s.perfect += 1;
      else if (ev.verdict === "good") s.good += 1;
      else if (ev.verdict === "bad") s.bad += 1;
      else if (ev.verdict === "no_match") s.noMatch += 1;

      if (ev.deltaMs != null && Number.isFinite(ev.deltaMs)) {
        bucket.deltas.push(ev.deltaMs);
      }
    }

    const sortedKeys = [...acc.keys()].sort((a, b) => {
      const ba = acc.get(a)!.stats;
      const bb = acc.get(b)!.stats;
      const weightDiff = bb.inputs + bb.notesMissed - (ba.inputs + ba.notesMissed);
      return weightDiff !== 0 ? weightDiff : a.localeCompare(b);
    });

    const out: Record<string, PieceTraceStats> = {};
    for (const key of sortedKeys) {
      const { stats, deltas } = acc.get(key)!;
      if (deltas.length > 0) {
        const sum = deltas.reduce((a, b) => a + b, 0);
        stats.meanDeltaMs = round1(sum / deltas.length);
        stats.medianDeltaMs = round1(computeMedian(deltas));
      }
      out[key] = stats;
    }
    return out;
  }

  /** Export complete trace payload as a JSON string (including `byPiece` summary). */
  exportJson(): string {
    const ctx = this.readContext();
    const events = this.getEvents();
    const byPiece = this.computeByPieceStats(events);
    return JSON.stringify(
      {
        version: 2,
        exportedAt: new Date().toISOString(),
        startedAt: this.startedAtIso,
        recordOnlyWhilePlaying: this.recordOnlyWhilePlaying,
        context: ctx,
        capacity: this.capacity,
        droppedCount: this.dropped,
        counters: this.snapshotCounters(),
        byPiece,
        events,
      },
      null,
      2,
    );
  }

  /**
   * Compact chat-ready diagnostic summary:
   * - Header (song, BPM, latency, crosstalk on/off, minVelocity, debounceMs, non-NoteOn traffic & callbackLagMs)
   * - `byPiece` breakdown (inputs, blocked counts, verdicts, misses, median/mean deltaMs)
   * - Last ~25 `NOTE_MISSED` events with `nearbyRawInputs` (±250ms, including blocked inputs)
   * - Recent `BLOCKED` inputs (up to 15)
   */
  formatSummaryText(maxHighlightEvents = 25): string {
    const ctx = this.readContext();
    const c = this.snapshotCounters();
    const events = this.getEvents();
    const byPiece = this.computeByPieceStats(events);
    const lags = events
      .filter((ev): ev is TraceInputEvent => ev.type === "INPUT" && ev.callbackLagMs != null)
      .map((ev) => ev.callbackLagMs as number);
    const otherStatusEntries = Object.entries(c.otherMidiByStatus);
    const otherStatusPart =
      otherStatusEntries.length > 0
        ? ` (${otherStatusEntries.map(([k, v]) => `${k}:${v}`).join(", ")})`
        : "";

    const lines: string[] = [
      "=== DrumTrainner MIDI Trace ===",
      `Música: ${ctx.songTitle || "(sem música)"} | Modo: ${ctx.mode} | BPM: ${Math.round(ctx.bpm)} | Latência: ${ctx.outputLatencyMs} ms | Só tocando: ${this.recordOnlyWhilePlaying ? "ON" : "OFF"}`,
      `Filtros: crosstalk=${ctx.crosstalkEnabled ? "ON" : "OFF"} | minVel=${ctx.minVelocity} | debounce=${ctx.debounceMs} ms`,
      `Totais: inputs=${c.totalInputs} (passaram=${c.passedInputs}, ignoradosForaPlay=${c.skippedNotPlaying}) | bloqueados: minVel=${c.blockedMinVelocity}, crosstalk=${c.blockedCrosstalk}, debounce=${c.blockedDebounce}, unmapped=${c.blockedUnmapped}, disabled=${c.blockedDisabledPiece} | crosstalkBypass=${c.crosstalkBypassed}`,
      `MIDI não-NoteOn: cc4(pedal)=${c.cc4Count}, noteOff=${c.noteOffCount}, outros=${c.otherMidiCount}${otherStatusPart} | pacotesMulti=${c.multiMessagePackets}, maxBytes=${c.maxPacketBytes}`,
      `Julgamento: perfect=${c.verdictPerfect}, good=${c.verdictGood}, bad=${c.verdictBad}, extraMiss=${c.verdictMiss}, noMatch=${c.verdictNoMatch} | NOTE_MISSED=${c.notesMissed} | buffer=${events.length}/${this.capacity} (descartados=${this.dropped})`,
    ];

    if (lags.length > 0) {
      const sortedLags = [...lags].sort((a, b) => a - b);
      const medLag = round1(computeMedian(sortedLags));
      const p95Lag = round1(sortedLags[Math.min(sortedLags.length - 1, Math.floor(sortedLags.length * 0.95))]);
      const maxLag = round1(sortedLags[sortedLags.length - 1]);
      lines.push(`CallbackLag (n=${lags.length}): med=${medLag}ms | p95=${p95Lag}ms | max=${maxLag}ms`);
    }

    const pieceEntries = Object.entries(byPiece);
    if (pieceEntries.length > 0) {
      lines.push("--- Por peça (byPiece) ---");
      for (const [piece, s] of pieceEntries) {
        const deltaPart =
          s.medianDeltaMs != null && s.meanDeltaMs != null
            ? ` Δmed=${fmtSigned(s.medianDeltaMs)}ms Δmean=${fmtSigned(s.meanDeltaMs)}ms`
            : "";
        lines.push(
          `${piece}: in=${s.inputs} blk(v=${s.blockedMinVelocity},deb=${s.blockedDebounce},xt=${s.blockedCrosstalk}) ok(P=${s.perfect},G=${s.good},B=${s.bad}) noMatch=${s.noMatch} missed=${s.notesMissed}${deltaPart}`,
        );
      }
    }

    const missedEvents = events.filter((ev): ev is TraceNoteMissedEvent => ev.type === "NOTE_MISSED");
    const missedTail = missedEvents.slice(-Math.max(1, maxHighlightEvents));
    if (missedTail.length > 0) {
      lines.push(`--- Últimos ${missedTail.length} NOTE_MISSED (±${MISSED_NEARBY_WINDOW_MS}ms) ---`);
      for (const ev of missedTail) {
        const chord = ev.expectedChordPieces.length ? `[${ev.expectedChordPieces.join("+")}]` : "[]";
        const nearby =
          ev.nearbyRawInputs.length === 0
            ? `NENHUM MIDI ±${MISSED_NEARBY_WINDOW_MS}ms`
            : ev.nearbyRawInputs
                .map((r) => {
                  const noteStr = r.rawNote != null ? `n${r.rawNote}` : r.source;
                  const blockStr = r.stageBlocked ? ` BLOCKED:${r.stageBlocked}` : "";
                  const lagStr = r.callbackLagMs != null && r.callbackLagMs >= 10 ? ` lag=${Math.round(r.callbackLagMs)}ms` : "";
                  const dtSign = r.dtFromNoteMs >= 0 ? `+${r.dtFromNoteMs}` : `${r.dtFromNoteMs}`;
                  return `${noteStr}(${r.mappedPiece ?? "?"} v${r.velocity} ${dtSign}ms${lagStr}${blockStr})`;
                })
                .join(", ");
        lines.push(
          `#${ev.seq} NOTE_MISSED piece=${ev.piece} beat=${ev.beat} chord=${chord} | nearby: ${nearby}`,
        );
      }
    }

    const blockedEvents = events.filter(
      (ev): ev is TraceInputEvent => ev.type === "INPUT" && ev.stageBlocked != null,
    );
    const blockedTail = blockedEvents.slice(-Math.min(15, Math.max(1, maxHighlightEvents)));
    if (blockedTail.length > 0) {
      lines.push(`--- Últimos ${blockedTail.length} BLOCKED ---`);
      for (const ev of blockedTail) {
        const rawStr =
          ev.rawNote != null
            ? `midi=${ev.rawNote} ch=${ev.channel ?? "?"} v=${ev.velocity}`
            : `${ev.source} v=${ev.velocity}`;
        const detailStr = formatFilterDetailInline(ev.filterDetail);
        const lagStr = ev.callbackLagMs != null && ev.callbackLagMs >= 10 ? ` lag=${Math.round(ev.callbackLagMs)}ms` : "";
        lines.push(
          `#${ev.seq} BLOCKED:${ev.stageBlocked} ${rawStr} piece=${ev.mappedPiece ?? "null"} beat=${ev.effectiveBeat ?? "?"}${lagStr}${detailStr}`,
        );
      }
    }

    if (missedTail.length === 0 && blockedTail.length === 0) {
      lines.push("Eventos críticos (BLOCKED / NOTE_MISSED): nenhum registrado.");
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

  private snapshotCounters(): HitTraceCounters {
    const otherMidiByStatus: Record<string, number> = {};
    for (let code = 0; code < 256; code++) {
      const n = this.otherMidiByStatusCode[code];
      if (n > 0) otherMidiByStatus[HEX_STATUS_LABELS[code]] = n;
    }
    return {
      ...this.counters,
      otherMidiByStatus,
    };
  }

  private buildSnapshot(): HitTraceSnapshot {
    return {
      enabled: this.enabled,
      recording: this.recording,
      recordOnlyWhilePlaying: this.recordOnlyWhilePlaying,
      eventCount: this.count,
      droppedCount: this.dropped,
      capacity: this.capacity,
      counters: this.snapshotCounters(),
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

function computeMedian(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function fmtSigned(n: number): string {
  return n > 0 ? `+${n}` : `${n}`;
}

function nowWallMs(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/** Shared app-wide MIDI/Judge trace recorder instance. */
export const hitTrace = new HitTraceRecorder(DEFAULT_TRACE_CAPACITY);
