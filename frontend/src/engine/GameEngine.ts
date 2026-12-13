import { AudioClock } from "../audio/AudioClock";
import { startPositionSec, type StartMode } from "../audio/leadIn";
import { chartNoteTimesSec } from "../audio/sync";
import { StemMixer, type StemMuteState } from "../audio/StemMixer";
import { Synth } from "../audio/Synth";
import { HitJudge } from "../judge/HitJudge";
import { InputHub, type MidiDevice } from "../input/InputHub";
import { Render } from "../render/Render";
import { PRESETS } from "../score/presets";
import { ScoreLoop } from "../score/ScoreLoop";
import { transportFromSong } from "../song/time";
import type { Song } from "../song/types";
import { songToScore } from "../song/toScore";
import type { PieceId, Score, ScoreAudio, StemId, VisualMode } from "../types/score";

export type HudSnapshot = {
  combo: number;
  mult: number;
  score: number;
  accuracy: number;
  perfect: number;
  earlyLate: number;
  miss: number;
  judgment: string;
  judgmentClass: string;
  msText: string;
  playing: boolean;
  sectionLabel: string;
  nextSection: { next: string; current: string; barsLeft: number };
  midiMonitor: string;
  midiDevices: MidiDevice[];
  midiSelectedId: string;
  flashPiece: PieceId | null;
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
  private raf = 0;
  private lastFrameAC: number | null = null;
  private hudListeners = new Set<HudListener>();
  private sectionLabel = "Seção: —";
  private nextSection = { next: "—", current: "—", barsLeft: 0 };
  private midiMonitor = "MIDI: —";
  private midiDevices: MidiDevice[] = [];
  private midiSelectedId = "";
  private flashPiece: PieceId | null = null;
  private flashTimer = 0;
  private started = false;

  constructor() {
    this.clock.bind(
      this.synth,
      () => this.loop.scheduleGuideWindow(),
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
        this.emitHud();
      },
    };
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
      early: ["CEDO", "early"],
      late: ["TARDE", "late"],
      miss: ["ERRO", "miss"],
    };
    const [judgment, judgmentClass] = j ? map[j] : ["—", ""];
    return {
      combo: this.judge.combo,
      mult: this.judge.multiplier(),
      score: this.judge.score,
      accuracy: this.judge.accuracy(),
      perfect: this.judge.perfect,
      earlyLate: this.judge.earlyLate,
      miss: this.judge.miss,
      judgment,
      judgmentClass,
      msText: `Δ ${this.judge.lastMs > 0 ? "+" : ""}${this.judge.lastMs} ms`,
      playing: this.clock.playing && !this.clock.paused,
      sectionLabel: this.sectionLabel,
      nextSection: this.nextSection,
      midiMonitor: this.midiMonitor,
      midiDevices: this.midiDevices,
      midiSelectedId: this.midiSelectedId,
      flashPiece: this.flashPiece,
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

  async loadScore(score: Score, once = false): Promise<boolean> {
    this.firstNoteSec = null;
    this.parkedIntro = false;
    this.loop.load(score, once);
    this.clock.bpm = score.bpm;
    this.clock.beatsPerBar = score.timeSignature[0] || 4;
    if (!once) this.clock.setTransport(null);
    this.clock.stop();
    this.stems.stop();
    this.stems.resetMixControls();
    this.judge.reset();
    this.loop.ensureFuture(this.clock.startBeat);
    this.emitHud();
    const ready = await this.stems.loadFromScoreAudio(score.audio);
    this.emitHud();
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
    if (!this.clock.playing || this.clock.paused) {
      const fromStart = !this.clock.playing && !this.clock.paused;
      if (fromStart) this.armLeadIn();
      this.parkedIntro = false;
      const resumed = await this.clock.play();
      if (!resumed) {
        this.stems.playbackError = "O navegador bloqueou o áudio. Clique em Play outra vez.";
      }
    } else {
      this.clock.pause();
      this.parkedIntro = false;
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

  attachSeparated(parts: Parameters<StemMixer["loadLocal"]>[0]) {
    this.parkedIntro = false;
    this.clock.stop();
    this.stems.stop();
    this.stems.loadLocal(parts);
    this.stems.setVolume("drums", 0);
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
