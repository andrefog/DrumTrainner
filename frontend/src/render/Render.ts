import type { AudioClock } from "../audio/AudioClock";
import type { HitJudge } from "../judge/HitJudge";
import type { ScoreLoop } from "../score/ScoreLoop";
import type { PieceId, VisualMode } from "../types/score";
import { drawMelodics } from "./melodics";
import type { Paint } from "./paint";
import { drawRockBand } from "./rockBand";
import { drawStaffScroll, drawUpperStaff } from "./staffDraw";
import type { RenderSoftHud } from "./soft";

export type { RenderSoftHud } from "./soft";

/** Canvas host for Rock Band 3D, Melodics, and Partitura. Each mode draws itself. */
export class Render {
  mode: VisualMode = "rockband";
  zoom = 1.2;
  coloredNotes = true;
  /** Disabled pieces stay on the highway, dimmed, and are not judged. */
  enabledPieces: ReadonlySet<PieceId> | null = null;
  canvas: HTMLCanvasElement | null = null;
  ctx: CanvasRenderingContext2D | null = null;
  upper: HTMLCanvasElement | null = null;
  uctx: CanvasRenderingContext2D | null = null;
  soft: RenderSoftHud = {};

  private _cssW = 0;
  private _cssH = 0;
  private _uW = 0;
  private _uH = 0;
  private _ro: ResizeObserver | null = null;

  constructor(
    private clock: AudioClock,
    private loop: ScoreLoop,
    private judge: HitJudge,
  ) {}

  attach(gameCanvas: HTMLCanvasElement, upperCanvas: HTMLCanvasElement) {
    this.canvas = gameCanvas;
    this.ctx = gameCanvas.getContext("2d");
    this.upper = upperCanvas;
    this.uctx = upperCanvas.getContext("2d");
    this._resize();
    this._ro?.disconnect();
    this._ro = new ResizeObserver(() => this._resize());
    if (gameCanvas.parentElement) this._ro.observe(gameCanvas.parentElement);
    if (upperCanvas.parentElement) this._ro.observe(upperCanvas.parentElement);
  }

  detach() {
    this._ro?.disconnect();
    this._ro = null;
  }

  private _resize() {
    if (!this.canvas || !this.ctx || !this.upper || !this.uctx) return;
    const stage = this.canvas.parentElement;
    if (!stage) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    this.canvas.width = Math.max(1, Math.floor(w * dpr));
    this.canvas.height = Math.max(1, Math.floor(h * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this._cssW = w;
    this._cssH = h;

    const wrap = this.upper.parentElement;
    if (!wrap) return;
    const uw = wrap.clientWidth;
    const uh = wrap.clientHeight;
    this.upper.width = Math.max(1, Math.floor(uw * dpr));
    this.upper.height = Math.max(1, Math.floor(uh * dpr));
    this.uctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this._uW = uw;
    this._uH = uh;
  }

  visibleBeats(): number {
    return 4 / this.zoom + 2;
  }

  draw(dt: number) {
    if (!this.ctx || !this.uctx) return;
    // Re-measure if layout wasn't ready on attach (0×0 stage → blank highway).
    if (this._cssW < 2 || this._cssH < 2 || this._uW < 2 || this._uH < 2) {
      this._resize();
    }
    const beat = this.clock.currentBeat();
    this.loop.ensureFuture(beat);
    if (this.clock.playing && !this.clock.paused) this.judge.scanMisses();
    this.judge.updateVisuals(dt);

    const paint = this.paint(beat);
    if (this.mode === "rockband") drawRockBand(paint);
    else if (this.mode === "melodics") drawMelodics(paint);
    else drawStaffScroll(paint);

    this.drawFloaters();
    drawUpperStaff(this.uctx, this._uW, this._uH, beat, paint, this.soft);
    this.refreshSoft(beat);
  }

  private paint(beat: number): Paint {
    return {
      ctx: this.ctx!,
      w: this._cssW,
      h: this._cssH,
      beat,
      clock: this.clock,
      loop: this.loop,
      judge: this.judge,
      colored: this.coloredNotes,
      enabled: this.enabledPieces,
      visibleBeats: this.visibleBeats(),
    };
  }

  private drawFloaters() {
    const ctx = this.ctx!;
    const w = this._cssW;
    const h = this._cssH;
    for (const floater of this.judge.floaters) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, floater.life);
      ctx.fillStyle = floater.color;
      ctx.font = "800 28px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(floater.text, w * floater.x, h * floater.y);
      ctx.restore();
    }
  }

  private refreshSoft(beat: number) {
    if (!this.loop.score) return;
    const absBar = Math.floor(beat / this.clock.beatsPerBar);
    const preview = this.loop.nextSectionPreview(absBar);
    this.soft.onNextSection?.({
      next: preview.next.name,
      current: preview.current.name,
      barsLeft: preview.barsLeft,
    });
  }
}
