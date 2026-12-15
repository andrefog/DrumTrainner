import { AudioClock } from "../audio/AudioClock";
import { startPositionSec, type StartMode } from "../audio/leadIn";
import { chartNoteTimesSec } from "../audio/sync";
import { StemMixer, type StemMuteState } from "../audio/StemMixer";
import { Synth } from "../audio/Synth";
import { HitJudge } from "../judge/HitJudge";
import { GOOD_MS, PIECE_ORDER } from "../pieces/mapping";
import type { SessionSummary } from "../judge/scoring";
import { liveTimingLabel, timingGauge } from "../judge/scoring";
import { InputHub, type MidiDevice } from "../input/InputHub";
import type { MidiStatus } from "../input/midiMap";
import { Render } from "../render/Render";
import { PRESETS } from "../score/presets";
import { ScoreLoop } from "../score/ScoreLoop";
import { transportFromSong } from "../song/time";
import type { Song } from "../song/types";
import { songToScore } from "../song/toScore";
import { countInBeatDurationSec, countInClickTimes, countInDownbeat, countInVisualBeat } from "../train/countIn";
import {
  activeLoopSpan,
  emptyLoop,
  positionInPattern,
  type LoopMarks,
} from "../train/loop";
import { clampSpeed } from "../train/speed";
import type { PieceId, Score, ScoreAudio, StemId, VisualMode } from "../types/score";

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
  learnPiece: PieceId | null;
  midiNotes: Record<string, number[]>;
  flashPiece: PieceId | null;
  countInBeat: 1 | 2 | 3 | 4 | null;
  speed: number;
  positionSec: number;
  durationSec: number;
  loopA: number | null;
  loopB: number | null;
  loopOn: boolean;
  summary: SessionSummary | null;
  summarySeq: number;
};

type HudListener = (hud: HudSnapshot) => void;

/** Composes clock, loop, judge, input, and renderers for the React shell. */
export class GameEngine {
  clock = new AudioClock();
  synth = new Synth(this.clock);
  stems = new StemMixer(this.clock);
  loop = new ScoreLoop(this.clock, this.synth);
  judge = new HitJudge(this.clock, this.synth, this.loop);
  input = new InputHub(this.clock, this.judge);
  render = new Render(this.clock, this.loop, this.judge);

  /** Where Play and Parar e Zerar put the transport. Default trims only dead silence. */
  startMode: StartMode = "silence";
  private firstNoteSec: number | null = null;
  /** True only while the transport is parked on the intro lead-in, not a user pause. */
  private parkedIntro = false;
  private countingIn = false;
  private countInArmed = true;
  private countInEnabled = false;
  private countInOnLoop = false;
  private countInLock = false;
  private countInStartAc = 0;
  private countInBeatSec = 0.5;
  private lastCountBeat: 1 | 2 | 3 | 4 | null = null;
  private finished = false;
  private loopMarks: LoopMarks = emptyLoop();
  private summary: SessionSummary | null = null;
  private summarySeq = 0;
  private rateToken = 0;
  private raf = 0;
  private lastFrameAC: number | null = null;
  private hudListeners = new Set<HudListener>();
  private sectionLabel = "Seção: —";
  private nextSection = { next: "—", current: "—", barsLeft: 0 };
  private midiMonitor = "MIDI: —";
  private midiDevices: MidiDevice[] = [];
  private midiSelectedId = "";
  private midiStatus: MidiStatus = "disconnected";
  private midiHitNonce = 0;
  private midiHitText = "Nenhum hit ainda";
  private flashPiece: PieceId | null = null;
  private flashTimer = 0;
  private started = false;

  constructor() {
    this.clock.bind(
      this.synth,
      () => this.onClockTick(),
      () => {
        this.stems.syncToTransport();
        this.emitHud();
      },
    );
    this.judge.listeners = {
      onHud: () => this.emitHud(),
      onFlashPiece: (id) => {
        this.flashPiece = id;
        this.emitHud();
        window.clearTimeout(this.flashTimer);
        this.flashTimer = window.setTimeout(() => {
          this.flashPiece = null;
          this.emitHud();
        }, 120);
      },
    };
    this.input.listeners = {
      onMidiMonitor: (text) => {
        this.midiMonitor = text;
        this.emitHud();
      },
      onDevices: (devices, selectedId) => {
        this.midiDevices = devices;
        this.midiSelectedId = selectedId;
        this.midiStatus = this.input.status;
        this.emitHud();
      },
      onStatus: (status) => {
        this.midiStatus = status;
        this.emitHud();
      },
      onHit: (text) => {
        this.midiHitText = text;
        this.midiHitNonce += 1;
        this.emitHud();
      },
      onMap: () => this.emitHud(),
      onLearn: () => this.emitHud(),
    };
    this.setActivePieces(PIECE_ORDER);
    this.render.soft = {
      onSectionLabel: (text) => {
        this.sectionLabel = text;
      },
      onNextSection: (info) => {
        this.nextSection = info;
      },
    };
  }

  subscribe(listener: HudListener): () => void {
    this.hudListeners.add(listener);
    listener(this.snapshot());
    return () => this.hudListeners.delete(listener);
  }

  snapshot(): HudSnapshot {
    const j = this.judge.lastJudgment;
    const map: Record<string, [string, string]> = {
      perfect: ["PERFEITO", "perfect"],
      good: ["BOM", "good"],
      miss: ["ERRO", "miss"],
    };
    const [judgment, judgmentClass] = j ? map[j] : ["—", ""];
    const averageMs = this.judge.board.averageMs();
    const midiNotes: Record<string, number[]> = {};
    for (const id of PIECE_ORDER) midiNotes[id] = this.input.pads.notesFor(id);
    return {
      combo: this.judge.combo,
      mult: this.judge.multiplier(),
      score: this.judge.score,
      accuracy: this.judge.accuracy(),
      perfect: this.judge.perfect,
      good: this.judge.good,
      miss: this.judge.miss,
      maxCombo: this.judge.maxCombo,
      judgment,
      judgmentClass,
      msText: `Δ ${this.judge.lastMs > 0 ? "+" : ""}${this.judge.lastMs} ms`,
      timingLabel: liveTimingLabel(averageMs),
      timingMs: averageMs,
      timingGauge: timingGauge(averageMs),
      playing: this.clock.playing && !this.clock.paused && !this.countingIn,
      sectionLabel: this.sectionLabel,
      nextSection: this.nextSection,
      midiMonitor: this.midiMonitor,
      midiDevices: this.midiDevices,
      midiSelectedId: this.midiSelectedId,
      midiStatus: this.midiStatus,
      midiHitNonce: this.midiHitNonce,
      midiHitText: this.midiHitText,
      learnPiece: this.input.learnPiece,
      midiNotes,
      flashPiece: this.flashPiece,
      countInBeat: this.visibleCountBeat(),
      speed: this.clock.playbackRate,
      positionSec: this.positionSec(),
      durationSec: this.durationSec(),
      loopA: this.loopMarks.aSec,
      loopB: this.loopMarks.bSec,
      loopOn: this.loopMarks.enabled,
      summary: this.summary,
      summarySeq: this.summarySeq,
    };
  }

  private emitHud() {
    const snap = this.snapshot();
    for (const l of this.hudListeners) l(snap);
  }

  start(gameCanvas: HTMLCanvasElement, upperCanvas: HTMLCanvasElement) {
    this.render.attach(gameCanvas, upperCanvas);
    if (!this.started) {
      this.started = true;
      void this.loadScore(PRESETS.groove_verso);
      void this.input.init();
      if (import.meta.env.DEV) {
        (window as unknown as { __drumEngine?: GameEngine }).__drumEngine = this;
      }
    }
    // Always (re)start the rAF loop. React StrictMode remounts cancel the previous
    // frame via stopLoop(); an early return here left the highway blank forever.
    this._startRenderLoop();
  }

  private _startRenderLoop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.lastFrameAC = null;
    const frame = () => {
      const now = this.clock.ctx ? this.clock.ctx.currentTime : 0;
      let dt = 1 / 60;
      if (this.lastFrameAC != null && this.clock.ctx) {
        dt = Math.min(0.05, Math.max(0, now - this.lastFrameAC));
      }
      this.lastFrameAC = now;
      this.render.draw(dt);
      this.raf = requestAnimationFrame(frame);
    };
    this.raf = requestAnimationFrame(frame);
  }

  stopLoop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.lastFrameAC = null;
    this.render.detach();
  }

  async loadScore(score: Score, once = false, keepAudio = false): Promise<boolean> {
    this.firstNoteSec = null;
    this.parkedIntro = false;
    this.finished = false;
    this.countingIn = false;
    this.countInArmed = true;
    this.loopMarks = emptyLoop();
    this.synth.cancelSticks();
    this.loop.load(score, once);
    this.clock.bpm = score.bpm;
    this.clock.beatsPerBar = score.timeSignature[0] || 4;
    if (!once) this.clock.setTransport(null);
    this.clock.stop();
    this.stems.stop();
    if (!keepAudio) this.stems.resetMixControls();
    this.judge.reset();
    this.loop.ensureFuture(this.clock.startBeat);
    this.emitHud();
    if (keepAudio) {
      if (this.clock.playbackRate < 0.999) await this.stems.preparePlaybackRate(this.clock.playbackRate);
      this.emitHud();
      return this.hasStems();
    }
    const ready = await this.stems.loadFromScoreAudio(score.audio);
    if (this.clock.playbackRate < 0.999) await this.stems.preparePlaybackRate(this.clock.playbackRate);
    this.emitHud();
    return ready;
  }

  /**
   * Swap the chart the trainer is playing. When `keepAudio` is set, stem
   * buffers that are already decoded stay loaded.
   */
  async applyEditedChart(song: Song, keepAudio: boolean): Promise<boolean> {
    const score = songToScore(song);
    this.clock.setTransport(transportFromSong(song));
    const ready = await this.loadScore(score, true, keepAudio);
    this.firstNoteSec = chartNoteTimesSec(song)[0] ?? null;
    this.armLeadIn();
    return ready;
  }

  /** Imported song.json: tempo map, offset, and a single pass instead of the preset loop. */
  async loadImportedSong(song: Song, playback?: ScoreAudio | null): Promise<boolean> {
    const score = songToScore(song);
    if (playback) {
      score.audio = {
        drums: playback.drums ?? null,
        backing: playback.backing ?? null,
        bass: playback.bass ?? null,
        other: playback.other ?? null,
        vocals: playback.vocals ?? null,
      };
    }
    this.clock.setTransport(transportFromSong(song));
    this.clock.bpm = score.bpm;
    const ready = await this.loadScore(score, true);
    this.firstNoteSec = chartNoteTimesSec(song)[0] ?? null;
    this.armLeadIn();
    return ready;
  }

  async loadPreset(id: string): Promise<boolean> {
    const score = PRESETS[id];
    if (!score) return false;
    const playing = this.clock.playing && !this.clock.paused;
    const ready = await this.loadScore(score);
    if (playing) await this.clock.play();
    return ready;
  }

  stopReset() {
    if (!this.finished) this.publishSummary();
    this.hardReset();
  }

  /** Start the same chart again from the cue, including the count-in when it is on. */
  async replay(): Promise<string | null> {
    this.hardReset();
    return this.togglePlay();
  }

  private hardReset() {
    this.finished = false;
    this.countingIn = false;
    this.countInArmed = true;
    this.countInLock = false;
    this.synth.cancelSticks();
    this.clock.stop();
    this.stems.stop();
    this.parkedIntro = false;
    this.loop.resetQueue();
    this.judge.reset();
    this.judge.floaters = [];
    if (!this.armLeadIn() && this.loop.score) this.loop.ensureFuture(this.clock.currentBeat());
    this.emitHud();
  }

  setStartMode(mode: StartMode) {
    this.startMode = mode;
    if (this.countingIn) this.abortCountIn();
    if (this.clock.playing && !this.clock.paused) return;
    if (!this.parkedIntro && this.clock.paused) return;
    this.clock.stop();
    this.stems.stop();
    this.parkedIntro = false;
    this.loop.resetQueue();
    this.judge.reset();
    if (!this.armLeadIn() && this.loop.score) this.loop.ensureFuture(this.clock.currentBeat());
    this.emitHud();
  }

  /** Returns a Portuguese error when the click started transport but no audio will be heard. */
  async togglePlay(): Promise<string | null> {
    if (this.countingIn) {
      this.abortCountIn();
      this.emitHud();
      return null;
    }
    if (!this.clock.playing || this.clock.paused) {
      const fromStart = !this.clock.playing && !this.clock.paused;
      if (fromStart) this.armLeadIn();
      if (this.countInEnabled && this.countInArmed) {
        this.parkedIntro = false;
        const error = await this.beginCountIn();
        this.emitHud();
        return error;
      }
      this.parkedIntro = false;
      this.countInArmed = false;
      const resumed = await this.clock.play();
      if (!resumed) {
        this.stems.playbackError = "O navegador bloqueou o áudio. Clique em Play outra vez.";
      }
    } else {
      this.clock.pause();
      this.parkedIntro = false;
      this.countInArmed = false;
    }
    this.emitHud();
    return this.stems.playbackError;
  }

  setStemMuted(id: StemId, muted: boolean) {
    this.stems.setMuted(id, muted);
  }

  setStemVolume(id: StemId, volume: number) {
    this.stems.setVolume(id, volume);
  }

  setFullMix(on: boolean) {
    this.stems.setFullMix(on);
  }

  /** Shift an imported chart against the audio. File playback stays put. */
  setChartOffset(offsetSec: number) {
    if (this.countingIn) this.abortCountIn();
    this.clock.setSongOffsetSec(offsetSec);
    if (this.clock.playing && !this.clock.paused) {
      this.stems.syncToTransport();
    } else if (this.parkedIntro) {
      this.armLeadIn();
    }
    this.loop.ensureFuture(this.clock.currentBeat());
    this.emitHud();
  }

  /**
   * Park at the lead-in when skipping is on and the transport is not already
   * playing. Returns whether the playhead moved off the start.
   */
  armLeadIn(): boolean {
    const mix = this.startMode === "silence" ? this.stems.audibleMix() : null;
    const start = startPositionSec(this.startMode, {
      samples: mix?.samples ?? null,
      sampleRate: mix?.sampleRate ?? 0,
      firstNoteSec: this.firstNoteSec,
      offsetSec: this.clock.songOffsetSec,
    });
    if (start <= 0.02) return false;
    const beat = this.clock.cueFilePosition(start);
    this.parkedIntro = true;
    this.loop.resetQueue();
    this.judge.reset();
    this.judge.floaters = [];
    this.loop.ensureFuture(beat);
    return true;
  }

  async attachSeparated(parts: Parameters<StemMixer["loadLocal"]>[0]) {
    this.parkedIntro = false;
    this.countingIn = false;
    this.synth.cancelSticks();
    this.clock.stop();
    this.stems.stop();
    this.stems.loadLocal(parts);
    this.stems.setVolume("drums", 0);
    if (this.clock.playbackRate < 0.999) await this.stems.preparePlaybackRate(this.clock.playbackRate);
    this.loop.resetQueue();
    this.judge.reset();
    if (this.loop.score) this.loop.ensureFuture(this.clock.startBeat);
    this.emitHud();
  }

  setStemSolo(id: StemId | null) {
    this.stems.setSolo(id);
  }

  stemMuteState(): StemMuteState {
    return this.stems.getMuteState();
  }

  hasStems(): boolean {
    return this.stems.hasStems();
  }

  /** Stem buffers currently decoded into AudioContext. */
  loadedStemIds(): StemId[] {
    return this.stems.loadedStemIds();
  }

  async setPlaybackRate(rate: number) {
    const token = ++this.rateToken;
    const next = clampSpeed(rate);
    if (this.countingIn) this.abortCountIn();
    await this.stems.preparePlaybackRate(next);
    if (token !== this.rateToken) return;
    this.clock.setPlaybackRate(next);
    if (this.clock.playing && !this.clock.paused) this.stems.syncToTransport();
    this.emitHud();
  }

  setCountIn(enabled: boolean, onLoop: boolean) {
    this.countInEnabled = enabled;
    this.countInOnLoop = onLoop;
    if (!enabled && this.countingIn) this.abortCountIn();
    this.emitHud();
  }

  setLoop(marks: LoopMarks) {
    this.loopMarks = marks;
    this.emitHud();
  }

  setActivePieces(pieces: readonly PieceId[]) {
    const enabled = new Set(pieces);
    this.judge.enabled = enabled;
    this.render.enabledPieces = enabled;
  }

  seekFile(filePos: number) {
    if (this.countingIn) this.abortCountIn();
    const playing = this.clock.playing && !this.clock.paused;
    this.countInArmed = !playing;
    this.finished = false;
    this.clock.seekFile(Math.max(0, filePos), playing);
    this.loop.resetQueue();
    this.loop.ensureFuture(this.clock.currentBeat());
    this.emitHud();
  }

  positionSec(): number {
    const file = this.clock.audioTimeForBeat(this.clock.currentBeat());
    return positionInPattern(file, this.patternSpanSec(), this.loop.once);
  }

  durationSec(): number {
    const audio = this.stems.longestDuration();
    if (this.loop.once) {
      const beats = Math.max(1, this.loop.patternBars * this.clock.beatsPerBar);
      return Math.max(audio, this.clock.audioTimeForBeat(beats), 1);
    }
    return Math.max(this.patternSpanSec(), 1);
  }

  private patternSpanSec(): number {
    const beats = Math.max(1, this.loop.patternBars * this.clock.beatsPerBar);
    return Math.abs(this.clock.audioTimeForBeat(beats) - this.clock.audioTimeForBeat(0));
  }

  private onClockTick() {
    if (this.consumeLoop()) return;
    this.loop.scheduleGuideWindow();
    this.refreshCountIn();
    this.maybeFinish();
  }

  private consumeLoop(): boolean {
    const span = activeLoopSpan(this.loopMarks);
    if (!span || this.countingIn || this.countInLock) return false;
    if (!this.clock.playing || this.clock.paused) return false;
    if (this.positionSec() < span.b) return false;
    if (this.countInEnabled && this.countInOnLoop) {
      this.enterLoopCountIn(span.a);
      return true;
    }
    this.clock.seekFile(span.a, true);
    this.loop.resetQueue();
    this.loop.ensureFuture(this.clock.currentBeat());
    return true;
  }

  private enterLoopCountIn(filePos: number) {
    if (this.countInLock) return;
    this.countInLock = true;
    this.countingIn = true;
    this.synth.cancelSticks();
    this.clock.seekFile(filePos, false);
    this.loop.resetQueue();
    this.loop.ensureFuture(this.clock.currentBeat());
    void this.beginCountIn().finally(() => {
      this.countInLock = false;
    });
  }

  private async beginCountIn(): Promise<string | null> {
    const ctx = this.clock.ensure();
    if (ctx.state === "suspended") {
      try {
        await ctx.resume();
      } catch {
        this.countingIn = false;
        return "O navegador bloqueou o áudio. Clique em Play outra vez.";
      }
    }
    if (ctx.state !== "running") {
      this.countingIn = false;
      return "O navegador bloqueou o áudio. Clique em Play outra vez.";
    }
    this.synth.cancelSticks();
    const bpm = 60 / this.clock.beatDuration(this.clock.currentBeat());
    const beatSec = countInBeatDurationSec(bpm, this.clock.playbackRate);
    const startAc = ctx.currentTime + 0.05;
    countInClickTimes(startAc, beatSec).forEach((when, index) => this.synth.stick(when, index === 0));
    this.countInStartAc = startAc;
    this.countInBeatSec = beatSec;
    this.countingIn = true;
    this.countInArmed = false;
    this.finished = false;
    this.clock.beginAt(countInDownbeat(startAc, beatSec));
    this.emitHud();
    return this.stems.playbackError;
  }

  private abortCountIn() {
    this.countingIn = false;
    this.countInArmed = true;
    this.synth.cancelSticks();
    if (this.clock.playing) this.clock.pause();
    this.stems.stop();
  }

  private visibleCountBeat(): 1 | 2 | 3 | 4 | null {
    if (!this.countingIn || !this.clock.ctx) return null;
    return countInVisualBeat(this.clock.ctx.currentTime, this.countInStartAc, this.countInBeatSec);
  }

  private refreshCountIn() {
    if (!this.countingIn) {
      if (this.lastCountBeat != null) {
        this.lastCountBeat = null;
        this.emitHud();
      }
      return;
    }
    const beat = this.visibleCountBeat();
    const done = this.clock.now() >= this.countInStartAc + this.countInBeatSec * 4;
    if (done) this.countingIn = false;
    const shown = done ? null : beat;
    if (shown !== this.lastCountBeat) {
      this.lastCountBeat = shown;
      this.emitHud();
    }
  }

  private maybeFinish() {
    if (this.finished || this.countingIn || this.countInLock) return;
    if (!this.loop.once || activeLoopSpan(this.loopMarks)) return;
    if (!this.clock.playing || this.clock.paused) return;
    const endBeat = this.loop.patternBars * this.clock.beatsPerBar;
    if (this.clock.now() < this.clock.timeForBeat(endBeat) + GOOD_MS / 1000) return;
    this.finished = true;
    this.publishSummary();
    this.clock.pause();
    this.stems.stop();
  }

  private publishSummary() {
    const summary = this.judge.summary();
    if (summary.perfect + summary.good + summary.miss === 0) return;
    this.summary = summary;
    this.summarySeq += 1;
    this.emitHud();
  }

  setMode(mode: VisualMode) {
    this.render.mode = mode;
  }

  setZoom(z: number) {
    this.render.zoom = z;
  }

  setColoredNotes(v: boolean) {
    this.render.coloredNotes = v;
  }

  getBpm() {
    return this.clock.bpm;
  }
}
