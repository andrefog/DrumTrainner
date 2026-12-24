import type { HitJudge } from "../judge/HitJudge";
import { liveTimingLabel, timingGauge } from "../judge/scoring";
import type { SessionSummary } from "../judge/scoring";
import type { MidiDevice, MidiMonitorEvent } from "../input/InputHub";
import type { MidiStatus } from "../input/midiMap";
import { PIECE_ORDER } from "../pieces/mapping";
import type { CountInView } from "../train/countIn";
import type { PieceId } from "../types/score";
import { formatDeltaMs, judgmentText } from "./hud";

export type HudSnapshot = {
  combo: number;
  mult: number;
  score: number;
  accuracy: number;
  perfect: number;
  good: number;
  miss: number;
  maxCombo: number;
  judgment: string;
  judgmentClass: string;
  msText: string;
  timingLabel: string;
  timingMs: number;
  timingGauge: number;
  playing: boolean;
  sectionLabel: string;
  nextSection: { next: string; current: string; barsLeft: number };
  midiMonitor: string;
  midiDevices: MidiDevice[];
  midiSelectedId: string;
  midiStatus: MidiStatus;
  midiHitNonce: number;
  midiHitText: string;
  lastMidiEvent: MidiMonitorEvent | null;
  learnPiece: PieceId | null;
  midiNotes: Record<string, number[]>;
  flashPiece: PieceId | null;
  countIn: CountInView | null;
  speed: number;
  positionSec: number;
  durationSec: number;
  loopA: number | null;
  loopB: number | null;
  loopOn: boolean;
  summary: SessionSummary | null;
  summarySeq: number;
};

export type HudInput = {
  judge: HitJudge;
  notesFor: (id: PieceId) => number[];
  learnPiece: PieceId | null;
  playing: boolean;
  sectionLabel: string;
  nextSection: HudSnapshot["nextSection"];
  midiMonitor: string;
  midiDevices: MidiDevice[];
  midiSelectedId: string;
  midiStatus: MidiStatus;
  midiHitNonce: number;
  midiHitText: string;
  lastMidiEvent: MidiMonitorEvent | null;
  flashPiece: PieceId | null;
  countIn: CountInView | null;
  speed: number;
  positionSec: number;
  durationSec: number;
  loopA: number | null;
  loopB: number | null;
  loopOn: boolean;
  summary: SessionSummary | null;
  summarySeq: number;
};

/** One read-only view of the trainer for React. */
export function buildHudSnapshot(input: HudInput): HudSnapshot {
  const [judgment, judgmentClass] = judgmentText(input.judge.lastJudgment);
  const averageMs = input.judge.board.averageMs();
  const midiNotes: Record<string, number[]> = {};
  for (const id of PIECE_ORDER) midiNotes[id] = input.notesFor(id);
  return {
    combo: input.judge.combo,
    mult: input.judge.multiplier(),
    score: input.judge.score,
    accuracy: input.judge.accuracy(),
    perfect: input.judge.perfect,
    good: input.judge.good,
    miss: input.judge.miss,
    maxCombo: input.judge.maxCombo,
    judgment,
    judgmentClass,
    msText: formatDeltaMs(input.judge.lastMs),
    timingLabel: liveTimingLabel(averageMs),
    timingMs: averageMs,
    timingGauge: timingGauge(averageMs),
    playing: input.playing,
    sectionLabel: input.sectionLabel,
    nextSection: input.nextSection,
    midiMonitor: input.midiMonitor,
    midiDevices: input.midiDevices,
    midiSelectedId: input.midiSelectedId,
    midiStatus: input.midiStatus,
    midiHitNonce: input.midiHitNonce,
    midiHitText: input.midiHitText,
    lastMidiEvent: input.lastMidiEvent,
    learnPiece: input.learnPiece,
    midiNotes,
    flashPiece: input.flashPiece,
    countIn: input.countIn,
    speed: input.speed,
    positionSec: input.positionSec,
    durationSec: input.durationSec,
    loopA: input.loopA,
    loopB: input.loopB,
    loopOn: input.loopOn,
    summary: input.summary,
    summarySeq: input.summarySeq,
  };
}
