import type { AudioClock } from "../audio/AudioClock";
import type { HitJudge } from "../judge/HitJudge";
import { DEFAULT_COLORS, type PieceColors } from "../pieces/colors";
import type { NoteStyle } from "../prefs/uiPrefs";
import type { ScoreLoop } from "../score/ScoreLoop";
import { getThemeById, themeHasAnimations, type ExperienceMode, type ThemeDefinition, type ThemeId } from "../theme/themes";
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
  /** Highway colors. The shell sets this with the profile theme. */
  private _stageTheme: ThemeId = "studio-dark";
  private _themeDef: ThemeDefinition = getThemeById("studio-dark");
  private _experienceMode: ExperienceMode = "adult";
  get stageTheme(): ThemeId {
    return this._stageTheme;
  }
  set stageTheme(next: ThemeId) {
    const def = getThemeById(next);
    if (this._stageTheme === def.id) return;
    this._stageTheme = def.id;
    this._themeDef = def;
    this._staticSkySig = "";
  }
  get experienceMode(): ExperienceMode {
    return this._experienceMode;
  }
  set experienceMode(next: ExperienceMode) {
    if (this._experienceMode === next) return;
    this._experienceMode = next;
    this._staticSkySig = "";
  }
  /** Decorative effects (legacy combined switch). */
  visualEffects = true;
  /** Star trails & hit impact bursts around notes. */
  noteParticles = true;
  /** Animated background elements on themes that support them (Céu Divertido). */
  themeAnimations = true;
  /** Pulsing track energy aura when entering Rock streak state. */
  streakGlow = true;
  /** Live Rock streak state (computed from mascot rock mood / high combo). */
  rockActive = false;
  /** Show sticking hand badges on 2D & 3D tracks. */
  showSticking = true;
  /** Enable heuristic auto-sticking on notes without explicit hand. */
  autoSticking = false;
  /** Universal R/L vs localized D/E hand notation. */
  useUniversalStickingNotation = true;
  /** Left-handed sticking mirror (presentation only). */
  leftHanded = false;
  /** Active app locale tag. */
  locale = "pt-BR";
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
  private _skyW = 0;
  private _skyH = 0;
  private _skyOriginX = 0;
  private _skyOriginY = 0;
  private _ro: ResizeObserver | null = null;
  private _magic = new FloorMagicController();
  private _padAnimator: ((nowMs: number, hitTimes: Partial<Record<PieceId, number>>) => void) | null = null;
  private _staticSkySig = "";
  private _lastSoftBar = -1;
  private _lastSoftScore: object | null = null;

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
    this._skyW = 0;
    this._skyH = 0;
    this._staticSkySig = "";
  }

  setVisualEffects(on: boolean) {
    this.setVisualOptions({ noteParticles: on, themeAnimations: on });
  }

  setVisualOptions(opts: { noteParticles?: boolean; themeAnimations?: boolean; streakGlow?: boolean }) {
    if (typeof opts.noteParticles === "boolean" && this.noteParticles !== opts.noteParticles) {
      this.noteParticles = opts.noteParticles;
      if (!opts.noteParticles) this._magic.clear();
    }
    if (typeof opts.themeAnimations === "boolean" && this.themeAnimations !== opts.themeAnimations) {
      this.themeAnimations = opts.themeAnimations;
      this._staticSkySig = "";
    }
    if (typeof opts.streakGlow === "boolean") {
      this.streakGlow = opts.streakGlow;
    }
    this.visualEffects = this.noteParticles || this.themeAnimations;
  }

  setRockActive(on: boolean) {
    this.rockActive = on;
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

    if (this.sky && this.skyCtx && this.sky.offsetParent) {
      const sw = this.sky.clientWidth;
      const sh = this.sky.clientHeight;
      if (sw >= 2 && sh >= 2) {
        const bw = Math.max(1, Math.floor(sw * dpr));
        const bh = Math.max(1, Math.floor(sh * dpr));
        if (this.sky.width !== bw || this.sky.height !== bh) {
          this.sky.width = bw;
          this.sky.height = bh;
        }
        this.skyCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this._skyW = sw;
        this._skyH = sh;
        const origin = this.originOf(this.canvas, this.sky);
        this._skyOriginX = origin.x;
        this._skyOriginY = origin.y;
        this._staticSkySig = "";
      }
    } else {
      this._skyW = 0;
      this._skyH = 0;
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
    const beat = this.clock.effectiveBeat();
    this.loop.ensureFuture(Math.max(this.clock.currentBeat(), beat));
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
      visualEffects: this.noteParticles,
      noteParticles: this.noteParticles,
      themeAnimations: this.themeAnimations,
      streakGlow: this.streakGlow,
      rockActive: this.rockActive,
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
      theme: this._stageTheme,
      themeDef: this._themeDef,
      experienceMode: this._experienceMode,
      stageSky: themeHasAnimations(this._stageTheme) && this.mode !== "staff" && this.skyLive(),
      showSticking: this.showSticking,
      autoSticking: this.autoSticking,
      useUniversalStickingNotation: this.useUniversalStickingNotation,
      leftHanded: this.leftHanded,
      locale: this.locale,
    };
  }

  /** One shared sky behind the highway on animated themes (never behind dedicated Sheet mode). */
  private drawStageSky() {
    if (!themeHasAnimations(this._stageTheme) || this.mode === "staff" || !this.sky || !this.skyCtx || !this.skyLive()) return;
    const w = this._skyW;
    const h = this._skyH;
    const palette = stagePalette(this._stageTheme);
    if (!this.themeAnimations) {
      const sig = `${this._stageTheme}:${w}x${h}`;
      if (this._staticSkySig === sig) return;
      this._staticSkySig = sig;
      drawHighwayBackdrop(
        this.skyCtx,
        w,
        h,
        { ...palette, decor: false },
        () => ({ left: Number.POSITIVE_INFINITY, right: Number.NEGATIVE_INFINITY }),
        0,
        h,
        0,
      );
      return;
    }
    this._staticSkySig = "";
    const road = this.stageRoad(h);
    drawHighwayBackdrop(
      this.skyCtx,
      w,
      h,
      { ...palette, decor: true },
      road.at,
      road.topY,
      road.bottomY,
      this.clock.now(),
    );
  }

  private skyLive(): boolean {
    return Boolean(this.sky && this._skyW >= 2 && this._skyH >= 2);
  }

  /**
   * Road edges in stage-sky pixels (computed from ResizeObserver-cached offsets, no reflow in rAF).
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
    if (this._cssW < 2 || this._cssH < 2 || this.mode === "staff") {
      return nowhere;
    }
    const ox = this._skyOriginX;
    const oy = this._skyOriginY;
    if (this.mode === "melodics") {
      return {
        topY: oy,
        bottomY: oy + this._cssH,
        at: () => ({ left: ox, right: ox + this._cssW }),
      };
    }
    const metrics = getHighwayMetrics(this._cssW, this._cssH, this.lanes.length);
    const spanY = Math.max(1, metrics.bottomY - metrics.topY);
    return {
      topY: oy + metrics.topY,
      bottomY: oy + metrics.bottomY,
      at: (y) => {
        const edgeY = y - oy;
        const persp = Math.max(0, Math.min(1, (edgeY - metrics.topY) / spanY));
        const curW = metrics.topW + (metrics.baseW - metrics.topW) * persp;
        return {
          left: ox + metrics.cx - curW / 2,
          right: ox + metrics.cx + curW / 2,
        };
      },
    };
  }

  private originOf(child: HTMLElement, parent: HTMLElement): { x: number; y: number } {
    const childBox = child.getBoundingClientRect();
    const parentBox = parent.getBoundingClientRect();
    return { x: childBox.left - parentBox.left, y: childBox.top - parentBox.top };
  }

  private refreshSoft(beat: number) {
    if (!this.loop.score) return;
    const absBar = Math.max(0, Math.floor(beat / this.clock.beatsPerBar));
    if (absBar === this._lastSoftBar && this.loop.score === this._lastSoftScore) return;
    this._lastSoftBar = absBar;
    this._lastSoftScore = this.loop.score;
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
