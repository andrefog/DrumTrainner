import type { AudioClock } from "../audio/AudioClock";
import type { HitJudge } from "../judge/HitJudge";
import { DEFAULT_COLORS, type PieceColors } from "../pieces/colors";
import type { NoteStyle } from "../prefs/uiPrefs";
import type { ScoreLoop } from "../score/ScoreLoop";
import type { ThemeId } from "../theme/themes";
import type { PieceId, VisualMode } from "../types/score";
import { drawMelodics } from "./melodics";
import type { Paint } from "./paint";
import { drawRockBand } from "./rockBand";
import { drawUpperStaff } from "./staffDraw";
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
    };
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
