import type { AudioClock } from "../audio/AudioClock";
import type { Synth } from "../audio/Synth";
import { hitTrace } from "../debug/hitTrace";
import { shouldPlayHitSound, type InputSource } from "../input/hitAudio";
import { sanitizeCallbackLagMs } from "../input/InputHub";
import { PIECES } from "../pieces/mapping";
import type { ScoreLoop } from "../score/ScoreLoop";
import type { Floater, Judgment, PieceId, RuntimeNote } from "../types/score";
import { DEFAULT_JUDGE_DIFFICULTY, type JudgeDifficultyId } from "./difficulty";
import {
  DEFAULT_HIT_WINDOW_PRESET,
  getHitWindows,
  JUDGMENT_DISPLAY,
  type HitWindowPresetId,
} from "./hitWindows";
import { Scoreboard, classifyDelta, hitDeltaMs, windowBeats } from "./scoring";

export type JudgeListeners = {
  onHud?: () => void;
  onFlashPiece?: (pieceId: PieceId) => void;
  onMatchedHit?: (info: { deltaMs: number; audioSec: number; beat: number }) => void;
};

export class HitJudge {
  board = new Scoreboard();
  lastJudgment: Judgment | null = null;
  lastMs = 0;
  floaters: Floater[] = [];
  receptorPulse = [0, 0, 0, 0];
  kickFlash = 0;
  pieceFlash: Record<string, number> = {};
  hitTimes: Partial<Record<PieceId, number>> = {};
  listeners: JudgeListeners = {};
  /** Pieces that score. Notes outside this set are dimmed and never count as misses. */
  enabled: ReadonlySet<PieceId> | null = null;
  /** 4-level judgment strictness: mamae (1) -> ninguem (2) -> baqueta (3) -> estepario (4). */
  difficulty: JudgeDifficultyId = DEFAULT_JUDGE_DIFFICULTY;
  /** Timing tolerance preset shared with Wait Mode (adult vs kid). */
  windowPreset: HitWindowPresetId = DEFAULT_HIT_WINDOW_PRESET;
  /** Ignore accidental hi-hat pedal chicks on Level 4 when the chart has no hihat_pedal notes. */
  ignoreAccidentalPedal = true;
  /** Tracks which distinct pads were already used on a chord beat (Level 2). */
  private chordPadsUsed = new Map<number, Set<PieceId>>();

  constructor(
    private clock: AudioClock,
    private synth: Synth,
    private loop: ScoreLoop,
  ) {}

  get combo() {
    return this.board.combo;
  }
  get maxCombo() {
    return this.board.maxCombo;
  }
  get score() {
    return this.board.score;
  }
  get perfect() {
    return this.board.perfect;
  }
  get good() {
    return this.board.good;
  }
  get poor() {
    return this.board.poor;
  }
  get miss() {
    return this.board.miss;
  }

  reset() {
    this.board.reset();
    this.lastJudgment = null;
    this.lastMs = 0;
    this.floaters = [];
    this.receptorPulse = [0, 0, 0, 0];
    this.kickFlash = 0;
    this.pieceFlash = {};
    this.hitTimes = {};
    this.chordPadsUsed.clear();
  }

  /** Clear per-chord pad memory when jumping playhead without resetting session score. */
  clearChordMemory() {
    this.chordPadsUsed.clear();
  }

  multiplier(): number {
    return this.board.multiplier();
  }

  accuracy(): number {
    return this.board.accuracy();
  }

  summary() {
    return this.board.summary();
  }

  allows(pieceId: PieceId): boolean {
    return !this.enabled || this.enabled.has(pieceId);
  }

  /**
   * True when the active chart expects an unhit note of `pieceId` inside the current hit window.
   * Used by `InputHub` so the anti-crosstalk filter never drops a legitimate simultaneous chord strike.
   */
  hasExpectedUnhitInWindow(pieceId: PieceId): boolean {
    if (!this.clock.playing || this.clock.paused || !this.allows(pieceId)) return false;
    const beatNow = this.clock.effectiveBeat();
    const windows = getHitWindows(this.windowPreset);
    const window = windowBeats(windows.poorMs, this.clock.beatDuration(beatNow), this.clock.playbackRate);
    if (this.loop.upcomingUnhit(pieceId, beatNow, window) != null) return true;
    if (this.difficulty === "mamae") {
      return this.loop.upcomingUnhitAny(beatNow, window, (n) => this.allows(n.piece), pieceId) != null;
    }
    if (this.difficulty === "ninguem") {
      return (
        this.loop.upcomingUnhitAny(
          beatNow,
          window,
          (n) => this.allows(n.piece) && !this.isPadUsedForBeat(n.beat, pieceId),
          pieceId,
        ) != null
      );
    }
    return false;
  }

  registerInput(
    pieceId: PieceId,
    velocity: number,
    source: InputSource = "pointer",
    callbackLagMs = 0,
  ) {
    const tracing = hitTrace.isRecording();
    this.flash(pieceId);
    const muteInternalPads = typeof this.synth.getMix === "function" ? this.synth.getMix().muteInternalPads : false;
    if (shouldPlayHitSound(source, this.clock.hitSound, muteInternalPads)) {
      if (typeof this.synth.padHit === "function") {
        this.synth.padHit(pieceId, this.clock.now(), velocity);
      } else {
        this.synth.hit(pieceId, this.clock.now(), velocity);
      }
    }
    if (!this.allows(pieceId)) {
      if (tracing) hitTrace.markActiveInputBlocked("disabledPiece");
      this.listeners.onFlashPiece?.(pieceId);
      return;
    }
    if (!this.clock.playing || this.clock.paused) {
      if (tracing) {
        hitTrace.annotateJudgment({
          piece: pieceId,
          velocity,
          source,
          verdict: "no_match",
          rejectReason: this.clock.paused ? "paused" : "not_playing",
          isPlaying: false,
        });
      }
      this.listeners.onFlashPiece?.(pieceId);
      return;
    }

    const lagSec = sanitizeCallbackLagMs(callbackLagMs) / 1000;
    const audioNow = this.clock.effectiveNow() - lagSec;
    const rawBeatNow = this.clock.effectiveBeat();
    const beatDur = this.clock.beatDuration(rawBeatNow);
    const beatNow =
      lagSec > 0 && beatDur > 0
        ? rawBeatNow - (lagSec * (this.clock.playbackRate || 1)) / beatDur
        : rawBeatNow;
    const windows = getHitWindows(this.windowPreset);
    const window = windowBeats(windows.poorMs, this.clock.beatDuration(beatNow), this.clock.playbackRate);

    if (this.difficulty === "mamae") {
      const anchor = this.loop.upcomingUnhitAny(beatNow, window, (n) => this.allows(n.piece), pieceId);
      if (!anchor) {
        if (tracing) {
          hitTrace.annotateJudgment({
            piece: pieceId,
            velocity,
            source,
            audioSec: audioNow,
            effectiveBeat: beatNow,
            verdict: "no_match",
            expectedAtBeat: this.loop.allPiecesAtBeat(beatNow, window),
            rejectReason: "no_upcoming_note",
          });
        }
        this.listeners.onFlashPiece?.(pieceId);
        return;
      }
      const deltaMs = hitDeltaMs(this.clock.timeForBeat(anchor.beat), audioNow);
      const judgment = classifyDelta(deltaMs, this.windowPreset);
      if (judgment === "miss") {
        if (tracing) {
          hitTrace.annotateJudgment({
            piece: pieceId,
            velocity,
            source,
            audioSec: audioNow,
            effectiveBeat: beatNow,
            verdict: "no_match",
            deltaMs,
            expectedAtBeat: this.loop.allPiecesAtBeat(anchor.beat),
            rejectReason: "out_of_window",
          });
        }
        this.listeners.onFlashPiece?.(pieceId);
        return;
      }
      const chord = this.loop.chordAt(anchor.beat, (n) => this.allows(n.piece));
      const matched = chord.length ? chord : [anchor];
      this.recordHit(matched, judgment, deltaMs, pieceId);
      if (tracing) {
        hitTrace.annotateJudgment({
          piece: pieceId,
          velocity,
          source,
          audioSec: audioNow,
          effectiveBeat: beatNow,
          verdict: judgment === "poor" ? "bad" : judgment,
          deltaMs,
          matchedNoteId: anchor.id,
          expectedAtBeat: this.loop.allPiecesAtBeat(anchor.beat),
        });
      }
      return;
    }

    if (this.difficulty === "ninguem") {
      const note = this.loop.upcomingUnhitAny(
        beatNow,
        window,
        (n) => this.allows(n.piece) && !this.isPadUsedForBeat(n.beat, pieceId),
        pieceId,
      );
      if (!note) {
        if (tracing) {
          hitTrace.annotateJudgment({
            piece: pieceId,
            velocity,
            source,
            audioSec: audioNow,
            effectiveBeat: beatNow,
            verdict: "no_match",
            expectedAtBeat: this.loop.allPiecesAtBeat(beatNow, window),
            rejectReason: "no_upcoming_note",
          });
        }
        this.listeners.onFlashPiece?.(pieceId);
        return;
      }
      const deltaMs = hitDeltaMs(this.clock.timeForBeat(note.beat), audioNow);
      const judgment = classifyDelta(deltaMs, this.windowPreset);
      if (judgment === "miss") {
        if (tracing) {
          hitTrace.annotateJudgment({
            piece: pieceId,
            velocity,
            source,
            audioSec: audioNow,
            effectiveBeat: beatNow,
            verdict: "no_match",
            deltaMs,
            expectedAtBeat: this.loop.allPiecesAtBeat(note.beat),
            rejectReason: "out_of_window",
          });
        }
        this.listeners.onFlashPiece?.(pieceId);
        return;
      }
      this.markPadUsed(note.beat, pieceId);
      this.recordHit([note], judgment, deltaMs, pieceId);
      if (tracing) {
        hitTrace.annotateJudgment({
          piece: pieceId,
          velocity,
          source,
          audioSec: audioNow,
          effectiveBeat: beatNow,
          verdict: judgment === "poor" ? "bad" : judgment,
          deltaMs,
          matchedNoteId: note.id,
          expectedAtBeat: this.loop.allPiecesAtBeat(note.beat),
        });
      }
      return;
    }

    const note = this.loop.upcomingUnhit(pieceId, beatNow, window);
    if (note && this.allows(note.piece)) {
      const deltaMs = hitDeltaMs(this.clock.timeForBeat(note.beat), audioNow);
      const judgment = classifyDelta(deltaMs, this.windowPreset);
      if (judgment !== "miss") {
        this.recordHit([note], judgment, deltaMs, pieceId);
        if (tracing) {
          hitTrace.annotateJudgment({
            piece: pieceId,
            velocity,
            source,
            audioSec: audioNow,
            effectiveBeat: beatNow,
            verdict: judgment === "poor" ? "bad" : judgment,
            deltaMs,
            matchedNoteId: note.id,
            expectedAtBeat: this.loop.allPiecesAtBeat(note.beat),
          });
        }
        return;
      }
    }

    if (this.difficulty === "estepario" && !this.shouldIgnoreExtraHit(pieceId, beatNow, window)) {
      const deltaMs = note ? hitDeltaMs(this.clock.timeForBeat(note.beat), audioNow) : 0;
      this.recordExtraMiss(pieceId, deltaMs);
      if (tracing) {
        hitTrace.annotateJudgment({
          piece: pieceId,
          velocity,
          source,
          audioSec: audioNow,
          effectiveBeat: beatNow,
          verdict: "miss",
          deltaMs,
          expectedAtBeat: note
            ? this.loop.allPiecesAtBeat(note.beat)
            : this.loop.allPiecesAtBeat(beatNow, window),
          rejectReason: note ? "out_of_window" : "extra_hit_miss",
        });
      }
      return;
    }

    if (tracing) {
      const deltaMs = note ? hitDeltaMs(this.clock.timeForBeat(note.beat), audioNow) : null;
      hitTrace.annotateJudgment({
        piece: pieceId,
        velocity,
        source,
        audioSec: audioNow,
        effectiveBeat: beatNow,
        verdict: "no_match",
        deltaMs,
        expectedAtBeat: note
          ? this.loop.allPiecesAtBeat(note.beat)
          : this.loop.allPiecesAtBeat(beatNow, window),
        rejectReason: note ? "out_of_window" : "no_upcoming_note",
      });
    }
    this.listeners.onFlashPiece?.(pieceId);
  }

  private shouldIgnoreExtraHit(pieceId: PieceId, beatNow: number, window: number): boolean {
    if (this.clock.silentBeforeBeat != null && beatNow < this.clock.silentBeforeBeat - window) {
      return true;
    }
    return this.ignoreAccidentalPedal && pieceId === "hihat_pedal" && !this.loop.hasPiece("hihat_pedal");
  }

  private chordKey(beat: number): number {
    return Math.round(beat * 50);
  }

  private isPadUsedForBeat(beat: number, pieceId: PieceId): boolean {
    return this.chordPadsUsed.get(this.chordKey(beat))?.has(pieceId) ?? false;
  }

  private markPadUsed(beat: number, pieceId: PieceId) {
    const key = this.chordKey(beat);
    let set = this.chordPadsUsed.get(key);
    if (!set) {
      set = new Set<PieceId>();
      this.chordPadsUsed.set(key, set);
      if (this.chordPadsUsed.size > 64) {
        const first = this.chordPadsUsed.keys().next().value;
        if (first !== undefined) this.chordPadsUsed.delete(first);
      }
    }
    set.add(pieceId);
  }

  private recordHit(
    notes: readonly RuntimeNote[],
    judgment: "perfect" | "good" | "poor",
    deltaMs: number,
    pieceId: PieceId,
  ) {
    for (const note of notes) {
      note.hit = true;
      note.judgment = judgment;
      this.board.register(judgment, deltaMs);
    }
    this.lastJudgment = judgment;
    this.lastMs = Math.round(deltaMs);
    const meta = JUDGMENT_DISPLAY[judgment];
    this.floaters.push({
      text: meta.floater,
      color: meta.color,
      x: 0.5,
      y: 0.55,
      life: 1,
      piece: pieceId,
    });
    this.listeners.onFlashPiece?.(pieceId);
    this.listeners.onHud?.();
    if (this.listeners.onMatchedHit) {
      const beat = this.clock.effectiveBeat();
      const audioSec = Math.max(0, this.clock.audioTimeForBeat(beat));
      this.listeners.onMatchedHit({ deltaMs, audioSec, beat });
    }
  }

  private recordExtraMiss(pieceId: PieceId, deltaMs: number) {
    this.board.markMiss();
    this.lastJudgment = "miss";
    this.lastMs = Math.round(deltaMs);
    const meta = JUDGMENT_DISPLAY.miss;
    this.floaters.push({
      text: meta.floater,
      color: meta.color,
      x: 0.5,
      y: 0.55,
      life: 1,
      piece: pieceId,
    });
    this.listeners.onFlashPiece?.(pieceId);
    this.listeners.onHud?.();
    if (this.listeners.onMatchedHit) {
      const beat = this.clock.effectiveBeat();
      const audioSec = Math.max(0, this.clock.audioTimeForBeat(beat));
      this.listeners.onMatchedHit({ deltaMs, audioSec, beat });
    }
  }

  scanMisses() {
    if (!this.clock.playing || this.clock.paused) return;
    const now = this.clock.effectiveNow();
    const limit = getHitWindows(this.windowPreset).poorMs / 1000;
    const tracing = hitTrace.isRecording();
    const wallNow = tracing ? (typeof performance !== "undefined" ? performance.now() : Date.now()) : 0;
    const effectiveBeat = tracing ? this.clock.effectiveBeat() : 0;
    let any = false;
    for (const note of this.loop.overdue(now - limit, (beat) => this.clock.timeForBeat(beat))) {
      if (!this.allows(note.piece)) {
        note.ignored = true;
        continue;
      }
      const late = now - this.clock.timeForBeat(note.beat);
      if (late > limit) {
        note.missed = true;
        note.judgment = "miss";
        this.board.markMiss();
        this.lastJudgment = "miss";
        this.lastMs = Math.round(late * 1000);
        const meta = JUDGMENT_DISPLAY.miss;
        this.floaters.push({
          text: meta.floater,
          color: meta.color,
          x: 0.5,
          y: 0.55,
          life: 1,
          piece: note.piece,
        });
        if (tracing) {
          hitTrace.recordNoteMissed({
            wallMs: wallNow,
            noteExpectedWallMs: wallNow - late * 1000,
            audioSec: now,
            effectiveBeat,
            noteId: note.id,
            piece: note.piece,
            beat: note.beat,
            expectedChordPieces: this.loop.allPiecesAtBeat(note.beat),
          });
        }
        any = true;
      }
    }
    if (any) this.listeners.onHud?.();
  }

  updateVisuals(dt: number) {
    for (let i = 0; i < 4; i++) this.receptorPulse[i] = Math.max(0, this.receptorPulse[i] - dt * 3.2);
    this.kickFlash = Math.max(0, this.kickFlash - dt * 3.2);
    for (const key of Object.keys(this.pieceFlash)) {
      this.pieceFlash[key] = Math.max(0, this.pieceFlash[key] - dt * 3.4);
    }
    this.floaters = this.floaters.filter((floater) => {
      floater.life -= dt * 1.4;
      floater.y -= dt * 0.25;
      return floater.life > 0;
    });
  }

  private flash(pieceId: PieceId) {
    this.pieceFlash[pieceId] = 1;
    this.hitTimes[pieceId] = typeof performance !== "undefined" ? performance.now() : Date.now();
    const piece = PIECES[pieceId];
    if (!piece) return;
    if (piece.kind === "kick") this.kickFlash = 1;
    else if (piece.lane >= 0) this.receptorPulse[piece.lane] = 1;
  }
}
