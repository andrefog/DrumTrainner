import {
  countInLabelAt,
  type CountInStyle,
  type CountInView,
} from "./countIn";

/**
 * Count-off state for the transport.
 * Click times live on `view`; the engine schedules the sticks from those same times.
 */
export class CountInGate {
  style: CountInStyle = "classic";
  enabled = true;
  onLoop = false;
  counting = false;
  armed = true;
  lock = false;
  view: CountInView | null = null;
  private lastLabel: string | null = null;

  arm(view: CountInView) {
    this.view = view;
    this.counting = true;
    this.armed = false;
    this.lastLabel = null;
  }

  /** Audio resume failed, or the phrase ended. The next Play still follows `armed`. */
  stopCounting() {
    this.counting = false;
    this.view = null;
    this.lastLabel = null;
  }

  /** User cancelled. The next Play from the cue counts in again. */
  cancel() {
    this.stopCounting();
    this.armed = true;
  }

  labelAt(now: number | null): string | null {
    if (!this.counting || !this.view || now == null) return null;
    return countInLabelAt(now, this.view);
  }

  /**
   * Advance the on-screen label. Returns whether it changed.
   * `audioNow` ends the count-off at the downbeat; `shownNow` is what the player sees.
   */
  advance(audioNow: number, shownNow: number | null): boolean {
    if (!this.counting || !this.view) {
      if (this.lastLabel == null) return false;
      this.lastLabel = null;
      return true;
    }
    const done = audioNow >= this.view.downbeat - 1e-4;
    if (done) {
      const changed = this.lastLabel != null;
      this.stopCounting();
      return changed;
    }
    const label = countInLabelAt(shownNow ?? audioNow, this.view);
    if (label === this.lastLabel) return false;
    this.lastLabel = label;
    return true;
  }
}
