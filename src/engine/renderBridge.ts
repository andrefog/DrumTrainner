import type { AudioClock } from "../audio/AudioClock";
import type { Render } from "../render/Render";

/** requestAnimationFrame bridge. Drawing never advances the musical clock. */
export class RenderBridge {
  private raf = 0;
  private lastFrameMs: number | null = null;

  start(_clock: AudioClock, render: Render) {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.lastFrameMs = null;
    const frame = (nowMs: number) => {
      let dt = 1 / 60;
      if (this.lastFrameMs != null) {
        dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) * 0.001));
      }
      this.lastFrameMs = nowMs;
      render.draw(dt);
      this.raf = requestAnimationFrame(frame);
    };
    this.raf = requestAnimationFrame(frame);
  }

  stop(render: Render) {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.lastFrameMs = null;
    render.detach();
  }
}
