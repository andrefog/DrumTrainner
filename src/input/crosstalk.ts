import type { PieceId } from "../types/score";

export type CrosstalkReason = "crosstalk" | "hihat_pedal";

export type CrosstalkConfig = {
  /** Time window (ms) after a strong hit during which weak hits on other pads are suppressed. */
  windowMs: number;
  /** Minimum MIDI velocity (1..127) for a strike to be considered strong enough to trigger rack vibration. */
  strongMinVel: number;
  /** Maximum absolute MIDI velocity for a neighboring pad hit to be treated as crosstalk. */
  weakMaxVel: number;
  /** Maximum ratio (incomingVel / strongVel) for a neighboring pad hit to be treated as crosstalk. */
  weakVelRatio: number;
  /** Minimum MIDI velocity for a hi-hat pedal chick to be treated as deliberate (ignores foot-rest noise). */
  pedalMinVel: number;
  /** Time window (ms) after a hi-hat stick strike during which a closing pedal chick is suppressed. */
  pedalHatWindowMs: number;
  /** Pedal velocity at or above which a chick is considered deliberate even right after a hi-hat strike. */
  pedalDeliberateVel: number;
};

export const DEFAULT_CROSSTALK_CONFIG: Readonly<CrosstalkConfig> = {
  windowMs: 35,
  strongMinVel: 55,
  weakMaxVel: 28,
  weakVelRatio: 0.35,
  pedalMinVel: 48,
  pedalHatWindowMs: 65,
  pedalDeliberateVel: 95,
};

type StrongSlot = {
  piece: PieceId | null;
  vel: number;
  atMs: number;
};

function emptySlot(): StrongSlot {
  return { piece: null, vel: 0, atMs: -Infinity };
}

/**
 * Zero-latency, zero-allocation MIDI input hygiene filter.
 * Suppresses weak mechanical pad-to-pad crosstalk and accidental hi-hat pedal chicks.
 */
export class CrosstalkFilter {
  enabled = true;
  private readonly cfg: CrosstalkConfig;
  private readonly slotA: StrongSlot = emptySlot();
  private readonly slotB: StrongSlot = emptySlot();
  private lastHatStickAtMs = -Infinity;

  constructor(config?: Partial<CrosstalkConfig>) {
    this.cfg = { ...DEFAULT_CROSSTALK_CONFIG, ...config };
  }

  setEnabled(on: boolean) {
    this.enabled = on;
    if (!on) this.reset();
  }

  reset() {
    this.slotA.piece = null;
    this.slotA.vel = 0;
    this.slotA.atMs = -Infinity;
    this.slotB.piece = null;
    this.slotB.vel = 0;
    this.slotB.atMs = -Infinity;
    this.lastHatStickAtMs = -Infinity;
  }

  /**
   * Evaluates a MIDI hit at `nowMs`.
   * Returns `null` if the hit should pass, or the suppression reason if it should be ignored.
   */
  evaluate(pieceId: PieceId, velocity: number, nowMs: number): CrosstalkReason | null {
    if (!this.enabled) return null;

    if (this.isAccidentalPedal(pieceId, velocity, nowMs)) {
      return "hihat_pedal";
    }

    if (this.isPadCrosstalk(pieceId, velocity, nowMs)) {
      return "crosstalk";
    }

    if (pieceId === "hihat_closed" || pieceId === "hihat_open") {
      this.lastHatStickAtMs = nowMs;
    }
    if (velocity >= this.cfg.strongMinVel) {
      this.recordStrongHit(pieceId, velocity, nowMs);
    }

    return null;
  }

  private isAccidentalPedal(pieceId: PieceId, velocity: number, nowMs: number): boolean {
    if (pieceId !== "hihat_pedal") return false;
    if (velocity < this.cfg.pedalMinVel) return true;
    const sinceHat = nowMs - this.lastHatStickAtMs;
    return sinceHat >= 0 && sinceHat <= this.cfg.pedalHatWindowMs && velocity < this.cfg.pedalDeliberateVel;
  }

  private isPadCrosstalk(pieceId: PieceId, velocity: number, nowMs: number): boolean {
    if (velocity > this.cfg.weakMaxVel) return false;
    return (
      this.matchesSlot(this.slotA, pieceId, velocity, nowMs) ||
      this.matchesSlot(this.slotB, pieceId, velocity, nowMs)
    );
  }

  private matchesSlot(slot: StrongSlot, pieceId: PieceId, velocity: number, nowMs: number): boolean {
    if (slot.piece === null || slot.piece === pieceId) return false;
    const elapsed = nowMs - slot.atMs;
    if (elapsed < 0 || elapsed > this.cfg.windowMs) return false;
    return velocity <= slot.vel * this.cfg.weakVelRatio;
  }

  private recordStrongHit(pieceId: PieceId, velocity: number, nowMs: number) {
    if (this.slotA.piece === pieceId) {
      this.writeSlot(this.slotA, pieceId, velocity, nowMs);
      return;
    }
    if (this.slotB.piece === pieceId) {
      this.writeSlot(this.slotB, pieceId, velocity, nowMs);
      return;
    }

    const aExpired = nowMs - this.slotA.atMs > this.cfg.windowMs;
    const bExpired = nowMs - this.slotB.atMs > this.cfg.windowMs;
    if (aExpired) {
      this.writeSlot(this.slotA, pieceId, velocity, nowMs);
    } else if (bExpired) {
      this.writeSlot(this.slotB, pieceId, velocity, nowMs);
    } else if (this.slotA.vel <= this.slotB.vel) {
      this.writeSlot(this.slotA, pieceId, velocity, nowMs);
    } else {
      this.writeSlot(this.slotB, pieceId, velocity, nowMs);
    }
  }

  private writeSlot(slot: StrongSlot, piece: PieceId, vel: number, atMs: number) {
    slot.piece = piece;
    slot.vel = vel;
    slot.atMs = atMs;
  }
}
