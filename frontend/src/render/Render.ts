import type { AudioClock } from "../audio/AudioClock";
import type { HitJudge } from "../judge/HitJudge";
import { DEFAULT_COLORS, type PieceColors } from "../pieces/colors";
import type { NoteStyle } from "../prefs/uiPrefs";
import type { ScoreLoop } from "../score/ScoreLoop";
import type { ThemeId } from "../theme/themes";
import type { PieceId, VisualMode } from "../types/score";
import { INFANTIL_BED_DROP, highwayFrame } from "./highwayFrame";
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
  /** Replaced by the shell when the chart or the lane setting changes. Not read every allocation. */
  lanes: readonly PieceId[] = [];
  colors: PieceColors = DEFAULT_COLORS;
  /** Disabled pieces stay on the highway, dimmed, and are not judged. */
  enabledPieces: ReadonlySet<PieceId> | null = null;
  canvas: HTMLCanvasElement | null = null;
  ctx: CanvasRenderingContext2D | null = null;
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
    if (this.sky) this._ro.observe(this.sky);
  }

  /** Infantil stage sky. The highway canvas stays clear so this drawing shows through. */
  attachSky(canvas: HTMLCanvasElement) {
    this.sky = canvas;
    this.skyCtx = canvas.getContext("2d");
    this._ro?.observe(canvas);
    this._resize();
  }

  detachSky() {
    if (this.sky && this._ro) this._ro.unobserve(this.sky);
    this.sky = null;
    this.skyCtx = null;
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
    const beat = this.clock.currentBeat();
    this.loop.ensureFuture(beat);
    if (this.clock.playing && !this.clock.paused) this.judge.scanMisses();
    this.judge.updateVisuals(dt);
    this.refreshSoft(beat);
    this.drawStageSky();
    if (this.mode === "staff" || this._cssW < 2 || this._cssH < 2) return;

    const paint = this.paint(beat);
    if (this.mode === "rockband") drawRockBand(paint);
    else drawMelodics(paint);

    if (this.uctx && this._uW >= 2 && this.upper?.offsetParent) {
      drawUpperStaff(this.uctx, this._uW, this._uH, beat, paint, this.soft);
    }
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
    const road = this.stageRoad(size.h);
    drawHighwayBackdrop(
      this.skyCtx,
      size.w,
      size.h,
      stagePalette("infantil"),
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
    const bed = this.stageTheme === "infantil" ? INFANTIL_BED_DROP : 20;
    const frame = highwayFrame(game.clientWidth, game.clientHeight, this.lanes.length, bed);
    return {
      topY: origin.y + frame.topY,
      bottomY: origin.y + frame.bedBottom,
      at: (y) => {
        const edgeY = y - origin.y;
        return { left: origin.x + frame.xAt(edgeY, 0), right: origin.x + frame.xAt(edgeY, 1) };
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
