/**
 * Pure PLL-style adaptive band tempo follower ("Baterista Noob").
 * Tracks recent valid drummer hits and gently nudges the band's playbackRate multiplier
 * to follow a steady drummer who is consistently early, late, or slightly off-tempo.
 *
 * Sign convention (matches `hitDeltaMs` in `src/judge/scoring.ts`):
 * - `deltaMs > 0`: drummer hit LATE  -> band slows down (`multiplier < 1.0`)
 * - `deltaMs < 0`: drummer hit EARLY -> band speeds up  (`multiplier > 1.0`)
 */

export const BAND_FOLLOWER_PITCH_PRESERVING_MAX_DEVIATION = 0.08;
export const BAND_FOLLOWER_NO_PITCH_MAX_DEVIATION = 0.03;

export const BAND_FOLLOWER_WINDOW_SIZE = 8;
export const BAND_FOLLOWER_WINDOW_MAX_AGE_SEC = 5.0;
export const BAND_FOLLOWER_MIN_HITS = 6;
export const BAND_FOLLOWER_MAX_SPREAD_MS = 28;
export const BAND_FOLLOWER_PHASE_DEADZONE_MS = 25;
export const BAND_FOLLOWER_SLOPE_DEADZONE_MS_PER_SEC = 6;
export const BAND_FOLLOWER_MAX_VALID_SLOPE_MS_PER_SEC = 180;
export const BAND_FOLLOWER_SILENCE_DECAY_SEC = 2.5;
export const BAND_FOLLOWER_STEP_BEATS = 1.5;
export const BAND_FOLLOWER_MIN_RATE_DELTA = 0.005;

export type BandFollowerHit = {
  /** Signed timing error in ms (`> 0` late, `< 0` early). */
  deltaMs: number;
  /** Musical/audio timestamp in seconds (monotonic while playing, frozen on pause). */
  audioSec: number;
  /** Continuous musical beat when the hit occurred. */
  beat: number;
};

export type BandFollowerOptions = {
  /** Max fractional deviation from 1.0 (0.08 for pitch-preserving engine, 0.03 otherwise). */
  maxDeviation?: number;
  /** Minimum musical beats between applied playbackRate updates (default 1.5). */
  minStepBeats?: number;
  /** Minimum fractional rate change required before committing an audio rate update (default 0.005 = 0.5%). */
  minRateDelta?: number;
};

export type BandFollowerStatus = {
  enabled: boolean;
  /** Applied playbackRate multiplier (e.g. 0.97 or 1.02; 1.0 when aligned or disabled). */
  multiplier: number;
  /** Rounded signed percentage delta from 1.0 (e.g. -3, +2, 0). */
  deltaPct: number;
  /** True when enabled and actively compensating by at least 1%. */
  active: boolean;
  /** Friendly PT-BR pill text when active, null otherwise. */
  label: string | null;
};

export function formatBandFollowerStatus(enabled: boolean, multiplier: number): BandFollowerStatus {
  const safeMult = Number.isFinite(multiplier) && multiplier > 0 ? multiplier : 1;
  const diff = safeMult - 1;
  const active = enabled && Math.abs(diff) >= 0.01;
  const deltaPct = Math.round(diff * 100);
  if (!active || deltaPct === 0) {
    return {
      enabled,
      multiplier: enabled ? safeMult : 1,
      deltaPct: 0,
      active: false,
      label: null,
    };
  }
  const label =
    deltaPct < 0
      ? `🎸 Banda te alcançando (${deltaPct}%)`
      : `🎸 Banda acelerando (+${deltaPct}%)`;
  return {
    enabled,
    multiplier: safeMult,
    deltaPct,
    active: true,
    label,
  };
}

type InternalHit = BandFollowerHit & {
  /** Band multiplier active when this hit occurred (for exact tempo estimation). */
  bandRate: number;
};

export class BandTempoFollower {
  private readonly maxDeviation: number;
  private readonly minStepBeats: number;
  private readonly minRateDelta: number;

  private enabled = false;
  private samples: InternalHit[] = [];
  private tempoMultiplier = 1;
  private phaseNudge = 0;
  private appliedMultiplier = 1;
  private lastHitAudioSec: number | null = null;
  private lastEvalBeat = -Infinity;
  private lastEvalAudioSec = -Infinity;

  constructor(options: BandFollowerOptions = {}) {
    this.maxDeviation = clamp(
      options.maxDeviation ?? BAND_FOLLOWER_PITCH_PRESERVING_MAX_DEVIATION,
      0.01,
      0.15,
    );
    this.minStepBeats = Math.max(0.5, options.minStepBeats ?? BAND_FOLLOWER_STEP_BEATS);
    this.minRateDelta = Math.max(0.001, options.minRateDelta ?? BAND_FOLLOWER_MIN_RATE_DELTA);
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  /** Enable or disable the follower. Disabling resets multiplier cleanly to 1.0. */
  setEnabled(on: boolean): boolean {
    const next = Boolean(on);
    if (this.enabled === next) return false;
    this.enabled = next;
    const changed = this.appliedMultiplier !== 1;
    this.reset();
    return changed;
  }

  /** Reset internal PLL state and window (called on pause, stop, seek, restart, or song switch). */
  reset() {
    this.samples = [];
    this.tempoMultiplier = 1;
    this.phaseNudge = 0;
    this.appliedMultiplier = 1;
    this.lastHitAudioSec = null;
    this.lastEvalBeat = -Infinity;
    this.lastEvalAudioSec = -Infinity;
  }

  currentMultiplier(): number {
    return this.enabled ? this.appliedMultiplier : 1;
  }

  currentTempoMultiplier(): number {
    return this.enabled ? this.tempoMultiplier : 1;
  }

  currentPhaseNudge(): number {
    return this.enabled ? this.phaseNudge : 0;
  }

  status(): BandFollowerStatus {
    return formatBandFollowerStatus(this.enabled, this.currentMultiplier());
  }

  /**
   * Record a matched hit (`perfect`, `good`, or `poor` — never `no_match` or `miss`).
   * Returns a new stepped multiplier if an evaluation step triggered an update, or `null`.
   */
  recordHit(hit: BandFollowerHit): number | null {
    if (!this.enabled) return null;
    if (
      !Number.isFinite(hit.deltaMs) ||
      !Number.isFinite(hit.audioSec) ||
      !Number.isFinite(hit.beat)
    ) {
      return null;
    }

    // If transport jumped backwards (seek/wrap without explicit reset), clear stale window.
    if (this.lastHitAudioSec != null && hit.audioSec < this.lastHitAudioSec - 0.25) {
      this.samples = [];
    }

    // Coalesce simultaneous chord hits (e.g. kick + hihat within 60ms) into a single rhythmic event
    // so chords don't double-weight the 8-hit window or shrink the regression time span.
    const prev = this.samples[this.samples.length - 1];
    if (prev && Math.abs(hit.audioSec - prev.audioSec) <= 0.06) {
      prev.deltaMs = (prev.deltaMs + hit.deltaMs) / 2;
      prev.audioSec = (prev.audioSec + hit.audioSec) / 2;
      prev.beat = (prev.beat + hit.beat) / 2;
      prev.bandRate = (prev.bandRate + this.appliedMultiplier) / 2;
    } else {
      this.samples.push({
        deltaMs: hit.deltaMs,
        audioSec: hit.audioSec,
        beat: hit.beat,
        bandRate: this.appliedMultiplier,
      });
    }
    this.lastHitAudioSec = hit.audioSec;
    this.pruneSamples(hit.audioSec);
    return this.evaluate(hit.audioSec, hit.beat);
  }

  /**
   * Periodic transport tick (e.g. from `AudioClock` scheduler, never from 60fps canvas).
   * Handles smooth return toward 1.0x when the drummer stops playing for > 2.5 seconds.
   * Never re-adapts from stale hits; only decays smoothly during silence.
   * Returns a new stepped multiplier when an audio rate update should be applied, or `null`.
   */
  tick(audioSec: number, beat: number): number | null {
    if (!this.enabled) return null;
    if (!Number.isFinite(audioSec) || !Number.isFinite(beat)) return null;
    const silentForSec =
      this.lastHitAudioSec == null ? Infinity : Math.max(0, audioSec - this.lastHitAudioSec);
    if (silentForSec <= BAND_FOLLOWER_SILENCE_DECAY_SEC) {
      return null;
    }
    const beatDelta = beat - this.lastEvalBeat;
    const secDelta = audioSec - this.lastEvalAudioSec;
    if (beatDelta < this.minStepBeats && secDelta < 0.75) {
      return null;
    }
    this.lastEvalBeat = beat;
    this.lastEvalAudioSec = audioSec;
    this.pruneSamples(audioSec);
    this.decayTowardUnity();
    return this.commitSteppedRate();
  }

  private evaluate(audioSec: number, beat: number): number | null {
    const beatDelta = beat - this.lastEvalBeat;
    const secDelta = audioSec - this.lastEvalAudioSec;
    if (beatDelta < this.minStepBeats && secDelta < 0.75) {
      return null;
    }
    this.lastEvalBeat = beat;
    this.lastEvalAudioSec = audioSec;

    this.pruneSamples(audioSec);

    const silentForSec =
      this.lastHitAudioSec == null ? Infinity : Math.max(0, audioSec - this.lastHitAudioSec);

    if (silentForSec > BAND_FOLLOWER_SILENCE_DECAY_SEC) {
      this.decayTowardUnity();
      return this.commitSteppedRate();
    }

    if (this.samples.length < BAND_FOLLOWER_MIN_HITS) {
      // Not enough hits yet: gently release temporary phase nudge while keeping tempo steady.
      this.phaseNudge = decayZero(this.phaseNudge, 0.35, 0.002);
      return this.commitSteppedRate();
    }

    const analysis = analyzeWindow(this.samples);
    if (!analysis.consistent) {
      // Irregular playing or isolated fill mistake: keep tempo stable and relax phase nudge slowly.
      this.phaseNudge = decayZero(this.phaseNudge, 0.4, 0.002);
      return this.commitSteppedRate();
    }

    // 1. Phase correction (temporary nudge to pull current denoised phase back inside ±25 ms)
    const maxPhaseNudge = Math.min(0.05, this.maxDeviation);
    let targetPhase = 0;
    const absPhase = Math.abs(analysis.currentPhaseMs);
    if (absPhase > BAND_FOLLOWER_PHASE_DEADZONE_MS) {
      const magnitude = (absPhase - 10) / 1100;
      targetPhase = clamp(-Math.sign(analysis.currentPhaseMs) * magnitude, -maxPhaseNudge, maxPhaseNudge);
    }
    this.phaseNudge += (targetPhase - this.phaseNudge) * 0.55;
    if (Math.abs(this.phaseNudge) < 0.002 && targetPhase === 0) {
      this.phaseNudge = 0;
    }

    // 2. Exact open-loop drummer tempo estimator:
    // By removing our own applied (bandRate - 1) phase shifts across the window,
    // `drummerTempo = 1 - slope(openLoopPhase) / 1000` is 100% decoupled from our own rate steps.
    if (analysis.timeSpanSec >= 1.2) {
      const estimatedTempo = clamp(
        1 - analysis.openLoopSlopeMsPerSec / 1000,
        1 - this.maxDeviation,
        1 + this.maxDeviation,
      );
      const tempoDiff = estimatedTempo - this.tempoMultiplier;
      if (Math.abs(tempoDiff) >= BAND_FOLLOWER_SLOPE_DEADZONE_MS_PER_SEC / 1000) {
        const step = clamp(tempoDiff * 0.45, -0.018, 0.018);
        this.tempoMultiplier = clamp(
          this.tempoMultiplier + step,
          1 - this.maxDeviation,
          1 + this.maxDeviation,
        );
      }
    }

    return this.commitSteppedRate();
  }

  private decayTowardUnity() {
    this.tempoMultiplier += (1 - this.tempoMultiplier) * 0.35;
    if (Math.abs(this.tempoMultiplier - 1) < 0.004) {
      this.tempoMultiplier = 1;
    }
    this.phaseNudge = decayZero(this.phaseNudge, 0.5, 0.002);
  }

  private commitSteppedRate(): number | null {
    const rawTarget = clamp(
      this.tempoMultiplier + this.phaseNudge,
      1 - this.maxDeviation,
      1 + this.maxDeviation,
    );
    const snappedTarget = Math.abs(rawTarget - 1) < 0.0035 ? 1 : round3(rawTarget);
    const diff = Math.abs(snappedTarget - this.appliedMultiplier);
    if (diff < this.minRateDelta && !(snappedTarget === 1 && this.appliedMultiplier !== 1)) {
      return null;
    }
    this.appliedMultiplier = snappedTarget;
    return this.appliedMultiplier;
  }

  private pruneSamples(nowAudioSec: number) {
    const cutoff = nowAudioSec - BAND_FOLLOWER_WINDOW_MAX_AGE_SEC;
    while (this.samples.length > 0 && this.samples[0].audioSec < cutoff) {
      this.samples.shift();
    }
    while (this.samples.length > BAND_FOLLOWER_WINDOW_SIZE) {
      this.samples.shift();
    }
  }
}

type WindowAnalysis = {
  medianDeltaMs: number;
  currentPhaseMs: number;
  openLoopSlopeMsPerSec: number;
  residualStdDevMs: number;
  timeSpanSec: number;
  consistent: boolean;
};

function analyzeWindow(samples: readonly InternalHit[]): WindowAnalysis {
  const n = samples.length;
  const deltas = samples.map((s) => s.deltaMs);
  const medianDeltaMs = computeMedian(deltas);

  // Reconstruct open-loop drummer phase `u[i]` by subtracting the cumulative phase shift
  // induced by our own `(bandRate - 1)` adjustments between consecutive hits.
  const openLoopPhase: number[] = new Array<number>(n);
  let cumulativeBandShiftMs = 0;
  for (let i = 0; i < n; i++) {
    if (i > 0) {
      const dtSec = Math.max(0, samples[i].audioSec - samples[i - 1].audioSec);
      cumulativeBandShiftMs += (samples[i].bandRate - 1) * 1000 * dtSec;
    }
    openLoopPhase[i] = samples[i].deltaMs - cumulativeBandShiftMs;
  }

  let sumT = 0;
  let sumU = 0;
  let minT = Infinity;
  let maxT = -Infinity;
  for (let i = 0; i < n; i++) {
    const t = samples[i].audioSec;
    sumT += t;
    sumU += openLoopPhase[i];
    if (t < minT) minT = t;
    if (t > maxT) maxT = t;
  }
  const meanT = sumT / n;
  const meanU = sumU / n;
  const timeSpanSec = Math.max(0, maxT - minT);

  let sTT = 0;
  let sTU = 0;
  for (let i = 0; i < n; i++) {
    const dt = samples[i].audioSec - meanT;
    sTT += dt * dt;
    sTU += dt * (openLoopPhase[i] - meanU);
  }

  const rawSlope = timeSpanSec >= 0.4 && sTT > 1e-6 ? sTU / sTT : 0;
  const openLoopSlopeMsPerSec = clamp(
    rawSlope,
    -BAND_FOLLOWER_MAX_VALID_SLOPE_MS_PER_SEC * 2,
    BAND_FOLLOWER_MAX_VALID_SLOPE_MS_PER_SEC * 2,
  );

  // Measure dispersion around the drummer's open-loop linear trend so both steady constant-offset
  // playing AND steady off-BPM playing pass cleanly (even across our own rate steps), while
  // erratic hits or isolated fill errors produce high residuals and are rejected.
  let sumSqResid = 0;
  for (let i = 0; i < n; i++) {
    const predicted = meanU + rawSlope * (samples[i].audioSec - meanT);
    const resid = openLoopPhase[i] - predicted;
    sumSqResid += resid * resid;
  }
  const residualStdDevMs = Math.sqrt(sumSqResid / n);
  const slopeSane = Math.abs(rawSlope) <= BAND_FOLLOWER_MAX_VALID_SLOPE_MS_PER_SEC;
  const consistent = slopeSane && residualStdDevMs <= BAND_FOLLOWER_MAX_SPREAD_MS;

  // Evaluate denoised phase at the latest hit timestamp (zero group-delay phase estimator)
  const latestOpenLoop = meanU + rawSlope * (samples[n - 1].audioSec - meanT);
  const currentPhaseMs = latestOpenLoop + cumulativeBandShiftMs;

  return {
    medianDeltaMs,
    currentPhaseMs,
    openLoopSlopeMsPerSec,
    residualStdDevMs,
    timeSpanSec,
    consistent,
  };
}

function computeMedian(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function decayZero(value: number, factor: number, snapThreshold: number): number {
  const next = value * (1 - factor);
  return Math.abs(next) < snapThreshold ? 0 : next;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}
