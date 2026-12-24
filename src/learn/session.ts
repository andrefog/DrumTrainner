import { COPY } from "./copy";

export const SESSION_MIN_MINUTES = 5;
export const SESSION_MAX_MINUTES = 10;
export const SESSION_DEFAULT_MINUTES = 8;
export const SESSION_WRAP_UP_SEC = 45;

export type SessionPhase = "idle" | "running" | "wrap-up" | "done";

export type SessionSnapshot = {
  phase: SessionPhase;
  elapsedSec: number;
  remainingSec: number;
  limitSec: number;
  minutes: number;
  /** Gentle line for the child. Null while the session is simply going. */
  message: string | null;
};

export function clampSessionMinutes(minutes: number): number {
  if (!Number.isFinite(minutes)) return SESSION_DEFAULT_MINUTES;
  return Math.min(SESSION_MAX_MINUTES, Math.max(SESSION_MIN_MINUTES, minutes));
}

export function sessionLimitSec(minutes = SESSION_DEFAULT_MINUTES): number {
  return Math.round(clampSessionMinutes(minutes) * 60);
}

export function formatMinutes(minutes: number): string {
  const rounded = Math.round(minutes * 10) / 10;
  if (Number.isInteger(rounded)) return String(rounded);
  return rounded.toFixed(1).replace(".", ",");
}

export function projectSession(
  startedAtMs: number | null,
  nowMs: number,
  limitSec: number,
  wrapUpSec = SESSION_WRAP_UP_SEC,
): SessionSnapshot {
  const limit = Math.max(1, Math.round(limitSec));
  const wrap = Math.min(Math.max(0, wrapUpSec), limit);
  const elapsed = startedAtMs == null ? 0 : Math.max(0, (nowMs - startedAtMs) / 1000);
  const phase = phaseOf(startedAtMs, elapsed, limit, wrap);
  const minutes = limit / 60;
  return {
    phase,
    elapsedSec: elapsed,
    remainingSec: Math.max(0, limit - elapsed),
    limitSec: limit,
    minutes,
    message: messageFor(phase, minutes),
  };
}

export class SessionTimer {
  private startedAt: number | null = null;

  constructor(
    private readonly now: () => number = Date.now,
    readonly limitSec = sessionLimitSec(),
    readonly wrapUpSec = SESSION_WRAP_UP_SEC,
  ) {}

  start(at = this.now()) {
    this.startedAt = at;
  }

  reset() {
    this.startedAt = null;
  }

  snapshot(at = this.now()): SessionSnapshot {
    return projectSession(this.startedAt, at, this.limitSec, this.wrapUpSec);
  }
}

function phaseOf(startedAtMs: number | null, elapsed: number, limit: number, wrap: number): SessionPhase {
  if (startedAtMs == null) return "idle";
  if (elapsed >= limit) return "done";
  if (wrap > 0 && elapsed >= limit - wrap) return "wrap-up";
  return "running";
}

function messageFor(phase: SessionPhase, minutes: number): string | null {
  if (phase === "idle") return COPY.session.suggest(formatMinutes(minutes));
  if (phase === "wrap-up") return COPY.session.wrapUp;
  if (phase === "done") return COPY.session.done;
  return null;
}
