import type { AudioClock } from "../audio/AudioClock";
import type { HitJudge } from "../judge/HitJudge";
import { DEFAULT_COLORS, type PieceColors } from "../pieces/colors";
import type { NoteStyle } from "../prefs/uiPrefs";
import type { ScoreLoop } from "../score/ScoreLoop";
import type { ThemeId } from "../theme/themes";
import type { PieceId, VisualMode } from "../types/score";
import { getHighwayMetrics } from "./arcadePads";
import { FloorMagicController } from "./floorMagic";
import { drawMelodics } from "./melodics";
import type { Paint } from "./paint";
import { drawRockBand } from "./rockBand";
import { drawHighwayBackdrop } from "./skyDecor";
import { drawUpperStaff } from "./staffDraw";
import { stagePalette } from "./stageLook";
import type { RenderSoftHud } from "./soft";

export type { RenderSoftHud } from "./soft";

/** Canvas host for Rock Band 3D, Melodics, and Partitura. Each mode draws itself. */
export class Render {
  mode: VisualMode = "rockband";
  zoom = 1.2;
  coloredNotes = true;
  noteStyle: NoteStyle = "instruments";
  /** Highway sky. The shell sets this with the profile theme. */
  stageTheme: ThemeId = "escuro";
  /** Decorative effects (star trails, impact bursts, drifting clouds, blinking sky notes). */
  visualEffects = true;
  /** Replaced by the shell when the chart or the lane setting changes. Not read every allocation. */
  lanes: readonly PieceId[] = [];
  colors: PieceColors = DEFAULT_COLORS;
  /** Disabled pieces stay on the highway, dimmed, and are not judged. */
  enabledPieces: ReadonlySet<PieceId> | null = null;
  canvas: HTMLCanvasElement | null = null;
  ctx: CanvasRenderingContext2D | null = null;
  fgCanvas: HTMLCanvasElement | null = null;
  fgCtx: CanvasRenderingContext2D | null = null;
  upper: HTMLCanvasElement | null = null;
  uctx: CanvasRenderingContext2D | null = null;
  /** One Infantil sky behind the highway and the score. Null on other themes. */
  sky: HTMLCanvasElement | null = null;
  skyCtx: CanvasRenderingContext2D | null = null;
  soft: RenderSoftHud = {};

  private _cssW = 0;
  private _cssH = 0;
  private _uW = 0;
  private _uH = 0;
  private _ro: ResizeObserver | null = null;
  private _magic = new FloorMagicController();
  private _padAnimator: ((nowMs: number, hitTimes: Partial<Record<PieceId, number>>) => void) | null = null;
  private _staticSkySig = "";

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
    this._ro.observe(gameCanvas);
    this._ro.observe(upperCanvas);
    if (this.fgCanvas) this._ro.observe(this.fgCanvas);
    if (this.sky) this._ro.observe(this.sky);
  }

  /** Foreground canvas sitting above the 3D SVG pads for falling notes & hit sparks. */
  attachForeground(canvas: HTMLCanvasElement) {
    this.fgCanvas = canvas;
    this.fgCtx = canvas.getContext("2d");
    this._ro?.observe(canvas);
    this._resize();
  }

  detachForeground() {
    if (this.fgCanvas && this._ro) this._ro.unobserve(this.fgCanvas);
    this.fgCanvas = null;
    this.fgCtx = null;
  }

  /** Register zero-rerender 60fps SVG pad depression callback. */
  attachPadAnimator(fn: ((nowMs: number, hitTimes: Partial<Record<PieceId, number>>) => void) | null) {
    this._padAnimator = fn;
  }

  /** Infantil stage sky. The highway canvas stays clear so this drawing shows through. */
  attachSky(canvas: HTMLCanvasElement) {
    this.sky = canvas;
    this.skyCtx = canvas.getContext("2d");
    this._staticSkySig = "";
    this._ro?.observe(canvas);
    this._resize();
  }

  detachSky() {
    if (this.sky && this._ro) this._ro.unobserve(this.sky);
    this.sky = null;
    this.skyCtx = null;
    this._staticSkySig = "";
  }

  setVisualEffects(on: boolean) {
    if (this.visualEffects === on) return;
    this.visualEffects = on;
    this._staticSkySig = "";
    if (!on) this._magic.clear();
  }

  detach() {
    this._ro?.disconnect();
    this._ro = null;
  }

  private _resize() {
    if (!this.canvas || !this.ctx) return;
    if (!this.canvas.offsetParent) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    this.canvas.width = Math.max(1, Math.floor(w * dpr));
    this.canvas.height = Math.max(1, Math.floor(h * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this._cssW = w;
    this._cssH = h;

    const fgActive = this.isFgActive();
    if (fgActive && this.fgCanvas && this.fgCtx) {
      this.fgCanvas.width = Math.max(1, Math.floor(w * dpr));
      this.fgCanvas.height = Math.max(1, Math.floor(h * dpr));
      this.fgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    if (!this.upper || !this.uctx || !this.upper.offsetParent) return;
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
    if (!this.ctx) return;
    // Re-measure only while the stage is actually on screen. A hidden canvas
    // must not force a layout read on every frame.
    if ((this._cssW < 2 || this._cssH < 2) && this.canvas?.offsetParent) this._resize();
    const dtSec = Math.min(0.05, Math.max(0.001, dt || 1 / 60));
    const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
    const beat = this.clock.currentBeat();
    this.loop.ensureFuture(beat);
    if (this.clock.playing && !this.clock.paused) this.judge.scanMisses();
    this.judge.updateVisuals(dtSec);
    this.refreshSoft(beat);
    this.drawStageSky();
    if (this.mode === "staff" || this._cssW < 2 || this._cssH < 2) return;

    const fgActive = this.isFgActive();
    if (fgActive && this.fgCtx) {
      this.fgCtx.clearRect(0, 0, this._cssW, this._cssH);
    }
    if (fgActive && this.mode === "rockband") {
      this._padAnimator?.(nowMs, this.judge.hitTimes);
    }

    const paint = this.paint(beat, dtSec, nowMs, fgActive);
    if (this.mode === "rockband") drawRockBand(paint);
    else drawMelodics(paint);

    if (this.uctx && this._uW >= 2 && this.upper?.offsetParent) {
      drawUpperStaff(this.uctx, this._uW, this._uH, beat, paint, this.soft);
    }
  }

  private isFgActive(): boolean {
    return Boolean(
      this.fgCanvas &&
        this.fgCtx &&
        this.canvas &&
        this.fgCanvas.parentElement === this.canvas.parentElement,
    );
  }

  private paint(beat: number, dt: number, nowMs: number, fgActive: boolean): Paint {
    return {
      ctx: this.ctx!,
      fgCtx: fgActive && this.fgCtx ? this.fgCtx : this.ctx!,
      w: this._cssW,
      h: this._cssH,
      beat,
      dt,
      nowMs,
      playing: this.clock.playing && !this.clock.paused,
      hasSvgPads: Boolean(fgActive && this._padAnimator),
      visualEffects: this.visualEffects,
      magic: this._magic,
      clock: this.clock,
      loop: this.loop,
      judge: this.judge,
      colored: this.coloredNotes,
      enabled: this.enabledPieces,
      visibleBeats: this.visibleBeats(),
      noteStyle: this.noteStyle,
      lanes: this.lanes,
      colors: this.colors,
      theme: this.stageTheme,
      stageSky: this.stageTheme === "infantil" && this.skyLive(),
    };
  }

  /** One sky for the whole Infantil stage. The highway does not paint a second one. */
  private drawStageSky() {
    if (this.stageTheme !== "infantil" || !this.sky || !this.skyCtx || !this.skyLive()) return;
    const size = this.fit(this.sky, this.skyCtx);
    if (!size) return;
    const palette = stagePalette("infantil");
    if (!this.visualEffects) {
      // Static gradient only — paint once per canvas size to save CPU/GPU.
      const sig = `${size.w}x${size.h}`;
      if (this._staticSkySig === sig) return;
      this._staticSkySig = sig;
      drawHighwayBackdrop(
        this.skyCtx,
        size.w,
        size.h,
        { ...palette, decor: false },
        () => ({ left: Number.POSITIVE_INFINITY, right: Number.NEGATIVE_INFINITY }),
        0,
        size.h,
        0,
      );
      return;
    }
    this._staticSkySig = "";
    const road = this.stageRoad(size.h);
    drawHighwayBackdrop(
      this.skyCtx,
      size.w,
      size.h,
      palette,
      road.at,
      road.topY,
      road.bottomY,
      this.clock.now(),
    );
  }

  private skyLive(): boolean {
    return Boolean(this.sky?.offsetParent && this.sky.clientWidth >= 2 && this.sky.clientHeight >= 2);
  }

  /**
   * Road edges in stage-sky pixels, so clouds stay off the 3D lanes
   * and still drift through the score column.
   */
  private stageRoad(height: number): {
    topY: number;
    bottomY: number;
    at: (y: number) => { left: number; right: number };
  } {
    const nowhere = {
      topY: 0,
      bottomY: height,
      at: () => ({ left: Number.POSITIVE_INFINITY, right: Number.NEGATIVE_INFINITY }),
    };
    const game = this.canvas;
    const sky = this.sky;
    if (!game || !sky || !game.offsetParent || this.mode === "staff" || this.mode === "melodics") {
      if (this.mode === "melodics" && game?.offsetParent && sky) {
        const origin = this.originOf(game, sky);
        return {
          topY: origin.y,
          bottomY: origin.y + game.clientHeight,
          at: () => ({ left: origin.x, right: origin.x + game.clientWidth }),
        };
      }
      return nowhere;
    }
    const origin = this.originOf(game, sky);
    const metrics = getHighwayMetrics(game.clientWidth, game.clientHeight, this.lanes.length);
    const spanY = Math.max(1, metrics.bottomY - metrics.topY);
    return {
      topY: origin.y + metrics.topY,
      bottomY: origin.y + metrics.bottomY,
      at: (y) => {
        const edgeY = y - origin.y;
        const persp = Math.max(0, Math.min(1, (edgeY - metrics.topY) / spanY));
        const curW = metrics.topW + (metrics.baseW - metrics.topW) * persp;
        return {
          left: origin.x + metrics.cx - curW / 2,
          right: origin.x + metrics.cx + curW / 2,
        };
      },
    };
  }

  private originOf(child: HTMLElement, parent: HTMLElement): { x: number; y: number } {
    const childBox = child.getBoundingClientRect();
    const parentBox = parent.getBoundingClientRect();
    return { x: childBox.left - parentBox.left, y: childBox.top - parentBox.top };
  }

  private fit(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D): { w: number; h: number } | null {
    if (!canvas.offsetParent) return null;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w < 2 || h < 2) return null;
    const bufferW = Math.max(1, Math.floor(w * dpr));
    const bufferH = Math.max(1, Math.floor(h * dpr));
    if (canvas.width !== bufferW || canvas.height !== bufferH) {
      canvas.width = bufferW;
      canvas.height = bufferH;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w, h };
  }

  private refreshSoft(beat: number) {
    if (!this.loop.score) return;
    const absBar = Math.floor(beat / this.clock.beatsPerBar);
    const { section, localBar } = this.loop.sectionAtBar(absBar);
    this.soft.onSectionLabel?.(
      `Seção: ${section.name} · compasso ${localBar - section.startBar + 1}/${section.barCount}`,
    );
    const preview = this.loop.nextSectionPreview(absBar);
    this.soft.onNextSection?.({
      next: preview.next.name,
      current: preview.current.name,
      barsLeft: preview.barsLeft,
    });
  }
}
