import type { AudioClock } from "../audio/AudioClock";
import type { HitJudge } from "../judge/HitJudge";
import { LANE_COLORS, PIECES } from "../pieces/mapping";
import type { ScoreLoop } from "../score/ScoreLoop";
import type { PieceId, RuntimeNote, VisualMode } from "../types/score";
import { roundRect } from "./helpers";

export type RenderSoftHud = {
  onSectionLabel?: (text: string) => void;
  onNextSection?: (html: { next: string; current: string; barsLeft: number }) => void;
};

/** Canvas renderers for Rock Band 3D, Melodics, and Partitura. */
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

  private dimmed(piece: string): boolean {
    return this.enabledPieces != null && !this.enabledPieces.has(piece as PieceId);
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

    if (this.mode === "rockband") this.drawRockBand(beat);
    else if (this.mode === "melodics") this.drawMelodics(beat);
    else this.drawStaffScroll(beat);

    this.drawFloaters();
    this.drawUpperStaff(beat);
    this.refreshSoft(beat);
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

  private drawFloaters() {
    const ctx = this.ctx!;
    const w = this._cssW;
    const h = this._cssH;
    for (const f of this.judge.floaters) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, f.life);
      ctx.fillStyle = f.color;
      ctx.font = "800 28px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(f.text, w * f.x, h * f.y);
      ctx.restore();
    }
  }

  private drawRockBand(beat: number) {
    const ctx = this.ctx!;
    const w = this._cssW;
    const h = this._cssH;
    ctx.clearRect(0, 0, w, h);

    const hitY = h * 0.82;
    const topY = h * 0.08;
    const roadH = h * 0.92;
    const maxRoadW = Math.min(w * 0.72, roadH * 1.15);
    const bottomW = maxRoadW;
    const topW = maxRoadW * 0.28;
    const cx = w / 2;

    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#0a1018");
    bg.addColorStop(1, "#05070b");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const xAt = (y: number, laneFrac: number) => {
      const t = (y - topY) / (hitY - topY);
      const half = topW / 2 + t * ((bottomW - topW) / 2);
      return cx - half + laneFrac * (half * 2);
    };

    ctx.beginPath();
    ctx.moveTo(cx - topW / 2, topY);
    ctx.lineTo(cx + topW / 2, topY);
    ctx.lineTo(cx + bottomW / 2, hitY + 20);
    ctx.lineTo(cx - bottomW / 2, hitY + 20);
    ctx.closePath();
    const roadGrad = ctx.createLinearGradient(0, topY, 0, hitY);
    roadGrad.addColorStop(0, "#141c28");
    roadGrad.addColorStop(1, "#1c2738");
    ctx.fillStyle = roadGrad;
    ctx.fill();

    for (let i = 0; i <= 4; i++) {
      ctx.beginPath();
      ctx.strokeStyle = i === 0 || i === 4 ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.08)";
      ctx.lineWidth = 2;
      ctx.moveTo(xAt(topY, i / 4), topY);
      ctx.lineTo(xAt(hitY + 20, i / 4), hitY + 20);
      ctx.stroke();
    }

    const vis = this.visibleBeats();
    const beatStart = Math.floor(beat);
    for (let b = beatStart; b <= beatStart + vis + 1; b++) {
      const y = this._yForBeatRB(beat, b, topY, hitY, vis);
      if (y < topY || y > hitY + 20) continue;
      const isBar = b % this.clock.beatsPerBar === 0;
      ctx.strokeStyle = isBar ? "rgba(56,189,248,0.35)" : "rgba(255,255,255,0.08)";
      ctx.beginPath();
      ctx.moveTo(xAt(y, 0), y);
      ctx.lineTo(xAt(y, 1), y);
      ctx.stroke();
    }

    if (this.judge.kickFlash > 0) {
      ctx.save();
      ctx.globalAlpha = this.judge.kickFlash * 0.35;
      ctx.fillStyle = "#f97316";
      ctx.fillRect(cx - bottomW / 2, hitY - 10, bottomW, 24);
      ctx.restore();
    }

    for (const note of this.loop.active) {
      if (note.hit) continue;
      const y = this._yForBeatRB(beat, note.beat, topY, hitY, vis);
      if (y < topY - 20 || y > hitY + 40) continue;
      this._drawRBNote(ctx, note, y, xAt, hitY);
    }

    for (let lane = 0; lane < 4; lane++) {
      const x0 = xAt(hitY, lane / 4);
      const x1 = xAt(hitY, (lane + 1) / 4);
      const rw = x1 - x0;
      const pulse = this.judge.receptorPulse[lane];
      ctx.save();
      ctx.strokeStyle = LANE_COLORS[lane];
      ctx.fillStyle = LANE_COLORS[lane];
      ctx.globalAlpha = 0.25 + pulse * 0.55;
      ctx.lineWidth = 3 + pulse * 4;
      roundRect(ctx, x0 + rw * 0.12, hitY - 14, rw * 0.76, 28, 8);
      ctx.fill();
      ctx.globalAlpha = 0.85;
      ctx.stroke();
      if (pulse > 0.2) {
        ctx.globalAlpha = pulse * 0.7;
        ctx.beginPath();
        ctx.arc((x0 + x1) / 2, hitY, 22 + pulse * 16, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = pulse * 0.85;
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc((x0 + x1) / 2, hitY, 6 + pulse * 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private _yForBeatRB(nowBeat: number, noteBeat: number, topY: number, hitY: number, vis: number) {
    const ahead = noteBeat - nowBeat;
    const t = 1 - ahead / vis;
    return topY + t * (hitY - topY);
  }

  private _drawRBNote(
    ctx: CanvasRenderingContext2D,
    note: RuntimeNote,
    y: number,
    xAt: (y: number, laneFrac: number) => number,
    hitY: number,
  ) {
    const piece = PIECES[note.piece];
    if (!piece) return;
    const scale = 0.45 + 0.55 * Math.max(0, Math.min(1, (y - 40) / (hitY - 40)));
    ctx.save();
    if (note.missed) ctx.globalAlpha = 0.35;
    if (this.dimmed(note.piece)) ctx.globalAlpha = 0.16;

    if (piece.kind === "kick") {
      const x0 = xAt(y, 0.05);
      const x1 = xAt(y, 0.95);
      ctx.fillStyle = piece.color;
      ctx.globalAlpha = note.missed ? 0.3 : 0.85;
      roundRect(ctx, x0, y - 7 * scale, x1 - x0, 14 * scale, 4);
      ctx.fill();
    } else {
      const lane = piece.lane;
      const x0 = xAt(y, lane / 4);
      const x1 = xAt(y, (lane + 1) / 4);
      const cx = (x0 + x1) / 2;
      const r = (piece.kind.includes("cymbal") ? 14 : 16) * scale;
      ctx.fillStyle = piece.color;
      ctx.beginPath();
      if (piece.kind.includes("cymbal")) {
        ctx.moveTo(cx, y - r);
        ctx.lineTo(cx + r, y);
        ctx.lineTo(cx, y + r * 0.55);
        ctx.lineTo(cx - r, y);
        ctx.closePath();
      } else {
        ctx.arc(cx, y, r, 0, Math.PI * 2);
      }
      ctx.fill();
      if (piece.kind === "cymbal_open") {
        ctx.strokeStyle = "#fff7a0";
        ctx.lineWidth = 3 * scale;
        ctx.beginPath();
        ctx.arc(cx, y, r + 5 * scale, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    if (note.missed) {
      ctx.strokeStyle = "#7f1d1d";
      ctx.lineWidth = 2;
      const cx =
        piece.kind === "kick"
          ? (xAt(y, 0) + xAt(y, 1)) / 2
          : (xAt(y, piece.lane / 4) + xAt(y, (piece.lane + 1) / 4)) / 2;
      ctx.beginPath();
      ctx.moveTo(cx - 8, y - 8);
      ctx.lineTo(cx + 8, y + 8);
      ctx.moveTo(cx + 8, y - 8);
      ctx.lineTo(cx - 8, y + 8);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawMelodics(beat: number) {
    const ctx = this.ctx!;
    const w = this._cssW;
    const h = this._cssH;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#0a0e14";
    ctx.fillRect(0, 0, w, h);

    const lanes = [
      { id: "kick", y: 0 },
      { id: "snare", y: 1 },
      { id: "hihat_closed", y: 2 },
      { id: "hihat_open", y: 2 },
      { id: "tom_high", y: 3 },
      { id: "ride", y: 4 },
      { id: "tom_mid", y: 5 },
      { id: "crash", y: 6 },
      { id: "tom_floor", y: 7 },
    ] as const;
    const laneCount = 8;
    const hitX = w * 0.18;
    const rowH = (h - 20) / laneCount;

    for (let i = 0; i < laneCount; i++) {
      ctx.fillStyle = i % 2 ? "#101722" : "#0d131c";
      ctx.fillRect(0, 10 + i * rowH, w, rowH);
    }

    ctx.strokeStyle = "rgba(255,255,255,0.5)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(hitX, 8);
    ctx.lineTo(hitX, h - 8);
    ctx.stroke();

    const vis = this.visibleBeats();
    const pxPerBeat = (w - hitX - 20) / vis;

    for (const note of this.loop.active) {
      if (note.hit) continue;
      const piece = PIECES[note.piece];
      if (!piece) continue;
      const laneMeta = lanes.find((l) => l.id === note.piece);
      if (!laneMeta) continue;
      const ahead = note.beat - beat;
      const x = hitX + ahead * pxPerBeat;
      if (x < -40 || x > w + 40) continue;
      const cy = 10 + laneMeta.y * rowH + rowH / 2;
      ctx.save();
      if (note.missed) ctx.globalAlpha = 0.35;
      if (this.dimmed(note.piece)) ctx.globalAlpha = 0.16;
      ctx.fillStyle = piece.color;
      if (piece.kind.includes("cymbal")) {
        ctx.beginPath();
        ctx.arc(x, cy, 10, 0, Math.PI * 2);
        ctx.fill();
        if (piece.kind === "cymbal_open") {
          ctx.strokeStyle = "#fff7a0";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(x, cy, 14, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (piece.kind === "kick") {
        roundRect(ctx, x - 18, cy - 8, 36, 16, 4);
        ctx.fill();
      } else {
        roundRect(ctx, x - 12, cy - 10, 24, 20, 4);
        ctx.fill();
      }
      if (note.missed) {
        ctx.strokeStyle = "#7f1d1d";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x - 8, cy - 8);
        ctx.lineTo(x + 8, cy + 8);
        ctx.moveTo(x + 8, cy - 8);
        ctx.lineTo(x - 8, cy + 8);
        ctx.stroke();
      }
      ctx.restore();
    }

    for (const row of lanes) {
      const flash = this.judge.pieceFlash[row.id] ?? 0;
      if (flash <= 0.05) continue;
      const cy = 10 + row.y * rowH + rowH / 2;
      const piece = PIECES[row.id];
      ctx.save();
      ctx.globalAlpha = flash * 0.9;
      ctx.strokeStyle = piece.color;
      ctx.fillStyle = piece.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(hitX, cy, 12 + flash * 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.font = "11px Segoe UI, sans-serif";
    ctx.fillStyle = "#8b9bb0";
    ctx.textAlign = "left";
    const labels = ["Bumbo", "Caixa", "Chimbal", "Tom 1", "Ride", "Tom 2", "Crash", "Surdo"];
    for (let i = 0; i < labels.length; i++) {
      ctx.fillText(labels[i], 8, 10 + i * rowH + rowH * 0.62);
    }
  }

  private drawStaffScroll(beat: number) {
    const ctx = this.ctx!;
    const w = this._cssW;
    const h = this._cssH;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#f4f1ea";
    ctx.fillRect(0, 0, w, h);

    const staffTop = h * 0.28;
    const gap = Math.min(18, h * 0.04);
    const hitX = w * 0.2;
    const vis = this.visibleBeats();
    const pxPerBeat = (w - hitX - 30) / vis;

    ctx.strokeStyle = "#1a1a1a";
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 5; i++) {
      const y = staffTop + i * gap;
      ctx.beginPath();
      ctx.moveTo(40, y);
      ctx.lineTo(w - 20, y);
      ctx.stroke();
    }

    ctx.fillStyle = "#222";
    const clefX = 48;
    const clefTop = staffTop;
    const clefBot = staffTop + gap * 4;
    ctx.fillRect(clefX, clefTop, 5, clefBot - clefTop);
    ctx.fillRect(clefX + 10, clefTop, 5, clefBot - clefTop);

    ctx.strokeStyle = "rgba(200,40,40,0.7)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(hitX, staffTop - gap);
    ctx.lineTo(hitX, staffTop + gap * 5);
    ctx.stroke();

    for (const note of this.loop.active) {
      if (note.hit) continue;
      const ahead = note.beat - beat;
      const x = hitX + ahead * pxPerBeat;
      if (x < 60 || x > w + 20) continue;
      this._drawStaffNote(ctx, note, x, staffTop, gap, this.coloredNotes);
    }

    let flash = 0;
    let flashColor = "#111";
    for (const [id, amount] of Object.entries(this.judge.pieceFlash)) {
      if (amount > flash) {
        flash = amount;
        flashColor = PIECES[id as PieceId]?.color ?? flashColor;
      }
    }
    if (flash > 0.05) {
      ctx.save();
      ctx.globalAlpha = flash * 0.85;
      ctx.strokeStyle = flashColor;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(hitX, staffTop - gap);
      ctx.lineTo(hitX, staffTop + gap * 5);
      ctx.stroke();
      ctx.restore();
    }
  }

  private _staffY(pieceId: string, staffTop: number, gap: number): number {
    const map: Record<string, number> = {
      crash: staffTop - gap * 0.85,
      hihat_closed: staffTop - gap * 0.5,
      hihat_open: staffTop - gap * 0.5,
      ride: staffTop,
      tom_high: staffTop + gap * 0.5,
      tom_mid: staffTop + gap * 1,
      snare: staffTop + gap * 1.5,
      tom_floor: staffTop + gap * 2.5,
      kick: staffTop + gap * 3.5,
    };
    return map[pieceId] ?? staffTop + gap * 2;
  }

  private _drawStaffNote(
    ctx: CanvasRenderingContext2D,
    note: { piece: string; missed: boolean },
    x: number,
    staffTop: number,
    gap: number,
    colored: boolean,
  ) {
    const piece = PIECES[note.piece as keyof typeof PIECES];
    if (!piece) return;
    const y = this._staffY(note.piece, staffTop, gap);
    const col = colored ? piece.color : "#111";
    ctx.save();
    if (note.missed) ctx.globalAlpha = 0.35;
    if (this.dimmed(note.piece)) ctx.globalAlpha *= 0.2;
    ctx.fillStyle = col;
    ctx.strokeStyle = col;

    const isX =
      piece.kind.includes("cymbal") ||
      note.piece === "ride" ||
      note.piece === "crash" ||
      note.piece.includes("hihat");
    if (isX) {
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(x - 7, y - 7);
      ctx.lineTo(x + 7, y + 7);
      ctx.moveTo(x + 7, y - 7);
      ctx.lineTo(x - 7, y + 8);
      ctx.stroke();
      if (note.piece === "hihat_open") {
        ctx.beginPath();
        ctx.arc(x, y + 12, 4, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (note.piece === "crash") {
        ctx.beginPath();
        ctx.moveTo(x - 10, y - 12);
        ctx.lineTo(x + 10, y - 16);
        ctx.stroke();
      }
    } else {
      ctx.beginPath();
      ctx.ellipse(x, y, 8, 6, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 1.6;
      const stemDown = note.piece === "kick";
      ctx.beginPath();
      if (stemDown) {
        ctx.moveTo(x - 8, y);
        ctx.lineTo(x - 8, y + gap * 2.2);
      } else {
        ctx.moveTo(x + 8, y);
        ctx.lineTo(x + 8, y - gap * 2.2);
      }
      ctx.stroke();
    }

    if (note.missed) {
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = "#7f1d1d";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 10, y - 10);
      ctx.lineTo(x + 10, y + 10);
      ctx.moveTo(x + 10, y - 10);
      ctx.lineTo(x - 10, y + 10);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawUpperStaff(beat: number) {
    if (!this.loop.score || !this.uctx) return;
    const ctx = this.uctx;
    const w = this._uW;
    const h = this._uH;
    ctx.clearRect(0, 0, w, h);

    const absBar = Math.floor(beat / this.clock.beatsPerBar);
    const { section, localBar } = this.loop.sectionAtBar(absBar);
    const notes = this.loop.notesForLocalBar(localBar);
    const beatInBar = beat % this.clock.beatsPerBar;

    const staffTop = 22;
    const gap = 8;
    const left = 70;
    const right = w - 24;
    const width = right - left;

    ctx.strokeStyle = "#9aa8bc";
    ctx.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
      const y = staffTop + i * gap;
      ctx.beginPath();
      ctx.moveTo(left, y);
      ctx.lineTo(right, y);
      ctx.stroke();
    }

    ctx.font = "700 11px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    for (let b = 0; b < 4; b++) {
      const x = left + ((b + 0.05) / 4) * width;
      const active = Math.floor(beatInBar) === b;
      ctx.fillStyle = active ? "#38bdf8" : "#6b7c91";
      ctx.fillText(String(b + 1), x, 14);
      if (active) {
        ctx.fillRect(x - 8, staffTop + gap * 4 + 6, 16, 3);
      }
    }

    for (const pn of notes) {
      const x = left + (pn.t / 4) * width;
      this._drawStaffNote(ctx, { piece: pn.piece, missed: false }, x, staffTop, gap, true);
    }

    this.soft.onSectionLabel?.(
      `Seção: ${section.name} · compasso ${localBar - section.startBar + 1}/${section.barCount}`,
    );
    void h;
  }
}
