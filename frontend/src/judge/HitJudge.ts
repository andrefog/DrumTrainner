import type { AudioClock } from "../audio/AudioClock";
import type { Synth } from "../audio/Synth";
import { GOOD_MS, PIECES } from "../pieces/mapping";
import type { ScoreLoop } from "../score/ScoreLoop";
import type { Floater, Judgment, PieceId } from "../types/score";
import { Scoreboard, classifyDelta, hitDeltaMs, windowBeats } from "./scoring";

export type JudgeListeners = {
  onHud?: () => void;
  onFlashPiece?: (pieceId: PieceId) => void;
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

  registerInput(pieceId: PieceId, velocity: number) {
    this.flash(pieceId);
    if (this.clock.hitSound) this.synth.hit(pieceId, this.clock.now(), velocity);
    if (!this.allows(pieceId) || !this.clock.playing || this.clock.paused) {
      this.listeners.onFlashPiece?.(pieceId);
      return;
    }

    const beatNow = this.clock.effectiveBeat();
    const window = windowBeats(GOOD_MS, this.clock.beatDuration(beatNow), this.clock.playbackRate);
    const note = this.loop.upcomingUnhit(pieceId, beatNow, window);
    if (!note || !this.allows(note.piece)) {
      this.listeners.onFlashPiece?.(pieceId);
      return;
    }

    const deltaMs = hitDeltaMs(this.clock.timeForBeat(note.beat), this.clock.effectiveNow());
    const judgment = classifyDelta(deltaMs);
    if (judgment === "miss") {
      this.listeners.onFlashPiece?.(pieceId);
      return;
    }

    note.hit = true;
    note.judgment = judgment;
    this.lastJudgment = judgment;
    this.lastMs = Math.round(deltaMs);
    this.board.register(judgment, deltaMs);
    this.floaters.push({
      text: judgment === "perfect" ? "PERFEITO" : "BOM",
      color: judgment === "perfect" ? "#4ade80" : "#fbbf24",
      x: 0.5,
      y: 0.55,
      life: 1,
      piece: pieceId,
    });
    this.listeners.onFlashPiece?.(pieceId);
    this.listeners.onHud?.();
  }

  scanMisses() {
    if (!this.clock.playing || this.clock.paused) return;
    const now = this.clock.effectiveNow();
    const limit = GOOD_MS / 1000;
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
        this.floaters.push({
          text: "ERRO",
          color: "#f87171",
          x: 0.5,
          y: 0.5,
          life: 1,
          piece: note.piece,
        });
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
