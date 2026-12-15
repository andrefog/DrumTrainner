import { countInBeatDurationSec, countInClickTimes, countInDownbeat, countInVisualBeat } from "./countIn";

/**
 * Count-in state for the trainer transport.
 * The engine still owns the AudioContext; this only tracks the four clicks and the on-screen beat.
 */
export class CountInGate {
  enabled = false;
  onLoop = false;
  counting = false;
  armed = true;
  lock = false;
  private startAc = 0;
  private beatSec = 0.5;
  private lastBeat: 1 | 2 | 3 | 4 | null = null;

  /** Schedule the four clicks. `now` is AudioContext time. Returns the downbeat time. */
  schedule(now: number, bpm: number, rate: number, stick: (when: number, accent: boolean) => void): number {
    const beatSec = countInBeatDurationSec(bpm, rate);
    const startAc = now + 0.05;
    countInClickTimes(startAc, beatSec).forEach((when, index) => stick(when, index === 0));
    this.startAc = startAc;
    this.beatSec = beatSec;
    this.counting = true;
    this.armed = false;
    return countInDownbeat(startAc, beatSec);
  }

  /** Audio resume failed. The count-in stops, and whether the next Play counts in stays as it was. */
  stopCounting() {
    this.counting = false;
  }

  /** User cancelled. The next Play from the cue counts in again. */
  cancel() {
    this.counting = false;
    this.armed = true;
  }

  visible(ctxTime: number | null): 1 | 2 | 3 | 4 | null {
    if (!this.counting || ctxTime == null) return null;
    return countInVisualBeat(ctxTime, this.startAc, this.beatSec);
  }

  /** Drop a stale on-screen beat after the count-in has already stopped. Does not touch the clock. */
  settle(): boolean {
    if (this.counting || this.lastBeat == null) return false;
    this.lastBeat = null;
    return true;
  }

  /**
   * Advance the on-screen beat. `audioNow` decides when the four beats are over;
   * `ctxTime` is what the player sees, and is null before an AudioContext exists.
   * Returns whether the HUD number changed.
   */
  advance(audioNow: number, ctxTime: number | null): boolean {
    if (!this.counting) return this.settle();
    const beat = ctxTime == null ? null : countInVisualBeat(ctxTime, this.startAc, this.beatSec);
    const done = audioNow >= this.startAc + this.beatSec * 4;
    if (done) this.counting = false;
    const shown = done ? null : beat;
    if (shown === this.lastBeat) return false;
    this.lastBeat = shown;
    return true;
  }
}
