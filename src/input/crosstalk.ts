import type { PieceId } from "../types/score";

export type CrosstalkReason = "crosstalk" | "hihat_pedal";

export type CrosstalkDetail = {
  strongPiece?: PieceId;
  strongVel?: number;
  dtMs?: number;
  ratio?: number;
  sinceHatMs?: number;
  pedalMinVel?: number;
  crosstalkReason: CrosstalkReason;
};

export type CrosstalkEvaluation = {
  reason: CrosstalkReason | null;
  detail: CrosstalkDetail | null;
};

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
    return this.evaluateDetailed(pieceId, velocity, nowMs).reason;
  }

  /**
   * Evaluates a MIDI hit with full diagnostic metadata (`strongPiece`, `strongVel`, `dtMs`, `ratio`).
   * Optional `isExpectedInWindow` prevents dropping a legitimate simultaneous chord strike
   * when the chart explicitly expects `pieceId` inside the active hit window.
   */
  evaluateDetailed(
    pieceId: PieceId,
    velocity: number,
    nowMs: number,
    isExpectedInWindow?: (piece: PieceId) => boolean,
  ): CrosstalkEvaluation & { bypassedForExpectedNote?: boolean } {
    if (!this.enabled) return { reason: null, detail: null };

    const pedalDetail = this.checkAccidentalPedal(pieceId, velocity, nowMs);
    if (pedalDetail) {
      if (isExpectedInWindow?.(pieceId)) {
        this.recordAcceptedHit(pieceId, velocity, nowMs);
        return { reason: null, detail: pedalDetail, bypassedForExpectedNote: true };
      }
      return { reason: "hihat_pedal", detail: pedalDetail };
    }

    const padDetail = this.checkPadCrosstalk(pieceId, velocity, nowMs);
    if (padDetail) {
      if (isExpectedInWindow?.(pieceId)) {
        this.recordAcceptedHit(pieceId, velocity, nowMs);
        return { reason: null, detail: padDetail, bypassedForExpectedNote: true };
      }
      return { reason: "crosstalk", detail: padDetail };
    }

    this.recordAcceptedHit(pieceId, velocity, nowMs);
    return { reason: null, detail: null };
  }

  private recordAcceptedHit(pieceId: PieceId, velocity: number, nowMs: number) {
    if (pieceId === "hihat_closed" || pieceId === "hihat_open") {
      this.lastHatStickAtMs = nowMs;
    }
    if (velocity >= this.cfg.strongMinVel) {
      this.recordStrongHit(pieceId, velocity, nowMs);
    }
  }

  private checkAccidentalPedal(
    pieceId: PieceId,
    velocity: number,
    nowMs: number,
  ): CrosstalkDetail | null {
    if (pieceId !== "hihat_pedal") return null;
    if (velocity < this.cfg.pedalMinVel) {
      return {
        crosstalkReason: "hihat_pedal",
        pedalMinVel: this.cfg.pedalMinVel,
      };
    }
    const sinceHat = nowMs - this.lastHatStickAtMs;
    if (sinceHat >= 0 && sinceHat <= this.cfg.pedalHatWindowMs && velocity < this.cfg.pedalDeliberateVel) {
      return {
        crosstalkReason: "hihat_pedal",
        sinceHatMs: Math.round(sinceHat * 10) / 10,
      };
    }
    return null;
  }

  private checkPadCrosstalk(
    pieceId: PieceId,
    velocity: number,
    nowMs: number,
  ): CrosstalkDetail | null {
    if (velocity > this.cfg.weakMaxVel) return null;
    return (
      this.matchSlotDetail(this.slotA, pieceId, velocity, nowMs) ??
      this.matchSlotDetail(this.slotB, pieceId, velocity, nowMs)
    );
  }

  private matchSlotDetail(
    slot: StrongSlot,
    pieceId: PieceId,
    velocity: number,
    nowMs: number,
  ): CrosstalkDetail | null {
    if (slot.piece === null || slot.piece === pieceId) return null;
    const elapsed = nowMs - slot.atMs;
    if (elapsed < 0 || elapsed > this.cfg.windowMs) return null;
    if (velocity <= slot.vel * this.cfg.weakVelRatio) {
      return {
        crosstalkReason: "crosstalk",
        strongPiece: slot.piece,
        strongVel: slot.vel,
        dtMs: Math.round(elapsed * 10) / 10,
        ratio: slot.vel > 0 ? Math.round((velocity / slot.vel) * 1000) / 1000 : 0,
      };
    }
    return null;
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
