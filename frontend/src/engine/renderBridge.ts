import type { AudioClock } from "../audio/AudioClock";
import type { Render } from "../render/Render";

/** requestAnimationFrame bridge. Drawing never advances the musical clock. */
export class RenderBridge {
  private raf = 0;
  private lastFrameAC: number | null = null;

  start(clock: AudioClock, render: Render) {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.lastFrameAC = null;
    const frame = () => {
      const now = clock.ctx ? clock.ctx.currentTime : 0;
      let dt = 1 / 60;
      if (this.lastFrameAC != null && clock.ctx) {
        dt = Math.min(0.05, Math.max(0, now - this.lastFrameAC));
      }
      this.lastFrameAC = now;
      render.draw(dt);
      this.raf = requestAnimationFrame(frame);
    };
    this.raf = requestAnimationFrame(frame);
  }

  stop(render: Render) {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.lastFrameAC = null;
    render.detach();
  }
}
