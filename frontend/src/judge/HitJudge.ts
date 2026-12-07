import type { AudioClock } from "../audio/AudioClock";
import type { Synth } from "../audio/Synth";
import { GOOD_MS, PERFECT_MS, PIECES } from "../pieces/mapping";
import type { ScoreLoop } from "../score/ScoreLoop";
import type { Floater, Judgment, PieceId } from "../types/score";

export type JudgeListeners = {
  onHud?: () => void;
  onFlashPiece?: (pieceId: PieceId) => void;
};

export class HitJudge {
  combo = 0;
  score = 0;
  perfect = 0;
  earlyLate = 0;
  miss = 0;
  lastJudgment: Judgment | null = null;
  lastMs = 0;
  floaters: Floater[] = [];
  receptorPulse = [0, 0, 0, 0];
  kickFlash = 0;
  pieceFlash: Record<string, number> = {};
  listeners: JudgeListeners = {};

  constructor(
    private clock: AudioClock,
    private synth: Synth,
    private loop: ScoreLoop,
  ) {}

  reset() {
    this.combo = 0;
    this.score = 0;
    this.perfect = 0;
    this.earlyLate = 0;
    this.miss = 0;
    this.lastJudgment = null;
    this.lastMs = 0;
    this.floaters = [];
    this.receptorPulse = [0, 0, 0, 0];
    this.kickFlash = 0;
    this.pieceFlash = {};
  }

  multiplier(): number {
    if (this.combo >= 30) return 4;
    if (this.combo >= 20) return 3;
    if (this.combo >= 10) return 2;
    return 1;
  }

  accuracy(): number {
    const total = this.perfect + this.earlyLate + this.miss;
    if (!total) return 100;
    return Math.round((100 * (this.perfect + this.earlyLate * 0.5)) / total);
  }

  registerInput(pieceId: PieceId, velocity: number) {
    this.pieceFlash[pieceId] = 1;
    const piece = PIECES[pieceId];
    if (piece) {
      if (piece.kind === "kick") this.kickFlash = 1;
      else if (piece.lane >= 0) this.receptorPulse[piece.lane] = 1;
    }
    if (this.clock.hitSound) this.synth.hit(pieceId, this.clock.now(), velocity);

    if (!this.clock.playing || this.clock.paused) {
      this.listeners.onFlashPiece?.(pieceId);
      return;
    }

    const beatNow = this.clock.effectiveBeat();
    const windowBeats = (GOOD_MS / 1000) * (this.clock.bpm / 60) * 1.05;
    const note = this.loop.upcomingUnhit(pieceId, beatNow, windowBeats);
    if (!note) {
      this.listeners.onFlashPiece?.(pieceId);
      return;
    }

    const deltaBeats = beatNow - note.beat;
    const deltaMs = deltaBeats * (60 / this.clock.bpm) * 1000;
    const abs = Math.abs(deltaMs);

    let judgment: Judgment;
    if (abs <= PERFECT_MS) {
      judgment = "perfect";
      this.perfect += 1;
      this.combo += 1;
      this.score += 100 * this.multiplier();
    } else if (abs <= GOOD_MS) {
      judgment = deltaMs < 0 ? "early" : "late";
      this.earlyLate += 1;
      this.combo += 1;
      this.score += 50 * this.multiplier();
    } else {
      return;
    }

    note.hit = true;
    note.judgment = judgment;
    this.lastJudgment = judgment;
    this.lastMs = Math.round(deltaMs);
    this.floaters.push({
      text: judgment === "perfect" ? "PERFEITO" : judgment === "early" ? "CEDO" : "TARDE",
      color: judgment === "perfect" ? "#4ade80" : "#fbbf24",
      x: 0.5,
      y: 0.55,
      life: 1,
      piece: pieceId,
    });
    this.listeners.onFlashPiece?.(pieceId);
    this.listeners.onHud?.();
  }

  scanMisses(currentBeat: number) {
    const missBeats = (GOOD_MS / 1000) * (this.clock.bpm / 60);
    let any = false;
    for (const note of this.loop.active) {
      if (note.hit || note.missed) continue;
      if (currentBeat - note.beat > missBeats) {
        note.missed = true;
        note.judgment = "miss";
        this.miss += 1;
        this.combo = 0;
        this.lastJudgment = "miss";
        this.lastMs = Math.round((currentBeat - note.beat) * (60 / this.clock.bpm) * 1000);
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
    for (let i = 0; i < 4; i++) this.receptorPulse[i] = Math.max(0, this.receptorPulse[i] - dt * 4);
    this.kickFlash = Math.max(0, this.kickFlash - dt * 3.5);
    for (const k of Object.keys(this.pieceFlash)) {
      this.pieceFlash[k] = Math.max(0, this.pieceFlash[k] - dt * 5);
    }
    this.floaters = this.floaters.filter((f) => {
      f.life -= dt * 1.4;
      f.y -= dt * 0.25;
      return f.life > 0;
    });
  }
}
