import type { PieceColors } from "../pieces/colors";
import { getThemeById, type ThemeId } from "../theme/themes";
import type { PieceId } from "../types/score";
import type { HighwayMetrics } from "./arcadePads";
import { isDimmed } from "./paint";
import { rgba } from "./stageLook";

/**
 * Offscreen cache for the static 3D highway surface (trapezoid backdrop, colored lane washes,
 * lane dividers, outer rails, hit line, and front edge).
 * Redraws only when dimensions, theme, lanes, enabled set, or piece colors change — turning
 * ~20 linear gradients per frame into a single `drawImage` blit at 60fps.
 */
export class HighwaySurfaceCache {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private sig = "";

  draw(
    target: CanvasRenderingContext2D,
    w: number,
    h: number,
    metrics: HighwayMetrics,
    lanes: readonly PieceId[],
    colors: PieceColors,
    enabled: ReadonlySet<PieceId> | null,
    theme: ThemeId,
  ) {
    if (typeof document === "undefined" || w < 2 || h < 2 || lanes.length === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const nextSig = this.signature(w, h, dpr, theme, lanes, colors, enabled);
    if (this.sig !== nextSig || !this.canvas || !this.ctx) {
      if (!this.canvas) {
        this.canvas = document.createElement("canvas");
        this.ctx = this.canvas.getContext("2d");
      }
      if (!this.ctx) return;
      this.canvas.width = Math.max(1, Math.floor(w * dpr));
      this.canvas.height = Math.max(1, Math.floor(h * dpr));
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.ctx.clearRect(0, 0, w, h);
      this.paintStaticSurface(this.ctx, metrics, lanes, colors, enabled, theme);
      this.sig = nextSig;
    }
    if (this.canvas) {
      target.drawImage(this.canvas, 0, 0, w, h);
    }
  }

  private signature(
    w: number,
    h: number,
    dpr: number,
    theme: ThemeId,
    lanes: readonly PieceId[],
    colors: PieceColors,
    enabled: ReadonlySet<PieceId> | null,
  ): string {
    let parts = `${w}x${h}@${dpr}|${theme}|`;
    for (let i = 0; i < lanes.length; i++) {
      const id = lanes[i];
      parts += `${id}:${colors[id]}:${isDimmed(enabled, id) ? 0 : 1},`;
    }
    return parts;
  }

  private paintStaticSurface(
    bgCtx: CanvasRenderingContext2D,
    metrics: HighwayMetrics,
    lanes: readonly PieceId[],
    colors: PieceColors,
    enabled: ReadonlySet<PieceId> | null,
    theme: ThemeId,
  ) {
    const count = lanes.length;
    const themeDef = getThemeById(theme);
    const hw = themeDef.highway;
    const isKidsStyle = themeDef.category === "kids";
    const { topY, bottomY, hitT, hitY, lerpX } = metrics;

    bgCtx.save();
    // 1. Soft base highway trapezoid driven by ThemeDefinition tokens
    bgCtx.beginPath();
    bgCtx.moveTo(lerpX(0, 0), topY);
    bgCtx.lineTo(lerpX(1, 0), topY);
    bgCtx.lineTo(lerpX(1, 1), bottomY);
    bgCtx.lineTo(lerpX(0, 1), bottomY);
    bgCtx.closePath();

    const bgGrad = bgCtx.createLinearGradient(0, topY, 0, bottomY);
    bgGrad.addColorStop(0, hw.trackGradTop);
    bgGrad.addColorStop(0.24, hw.trackGradMid);
    bgGrad.addColorStop(1, hw.trackGradBottom);
    bgCtx.fillStyle = bgGrad;
    bgCtx.fill();

    // 2. Subtle colored lane washes
    for (let i = 0; i < count; i++) {
      const id = lanes[i];
      const color = colors[id];
      const muted = isDimmed(enabled, id);
      const f0 = i / count;
      const f1 = (i + 1) / count;

      bgCtx.beginPath();
      bgCtx.moveTo(lerpX(f0, 0), topY);
      bgCtx.lineTo(lerpX(f1, 0), topY);
      bgCtx.lineTo(lerpX(f1, 1), bottomY);
      bgCtx.lineTo(lerpX(f0, 1), bottomY);
      bgCtx.closePath();

      const laneGrad = bgCtx.createLinearGradient(0, topY, 0, bottomY);
      const baseAlpha = muted ? 0.03 : hw.laneAlpha * 0.72;
      laneGrad.addColorStop(0, rgba(color, 0));
      laneGrad.addColorStop(0.28, rgba(color, baseAlpha * 0.35));
      laneGrad.addColorStop(1, rgba(color, baseAlpha));
      bgCtx.fillStyle = laneGrad;
      bgCtx.fill();
    }

    // 3. Crisp lane dividers + beveled outer rails for glossy kids themes
    for (let i = 0; i <= count; i++) {
      const frac = i / count;
      const isOuter = i === 0 || i === count;

      if (isOuter && isKidsStyle) {
        bgCtx.beginPath();
        bgCtx.moveTo(lerpX(frac, 0), topY);
        bgCtx.lineTo(lerpX(frac, 1), bottomY);
        const railGrad = bgCtx.createLinearGradient(0, topY, 0, bottomY);
        railGrad.addColorStop(0, "rgba(255, 255, 255, 0)");
        railGrad.addColorStop(0.3, hw.outerRailGlow);
        railGrad.addColorStop(1, hw.outerRail);
        bgCtx.strokeStyle = railGrad;
        bgCtx.lineWidth = 7;
        bgCtx.stroke();

        bgCtx.strokeStyle = "rgba(255, 255, 255, 0.55)";
        bgCtx.lineWidth = 1.6;
        bgCtx.stroke();
        continue;
      }

      bgCtx.beginPath();
      bgCtx.moveTo(lerpX(frac, 0), topY);
      bgCtx.lineTo(lerpX(frac, 1), bottomY);
      const divGrad = bgCtx.createLinearGradient(0, topY, 0, bottomY);
      divGrad.addColorStop(0, "rgba(255,255,255,0)");
      divGrad.addColorStop(0.28, isOuter ? "rgba(255,255,255,0.42)" : "rgba(255,255,255,0.22)");
      divGrad.addColorStop(1, isOuter ? hw.outerRail : hw.laneDivider);
      bgCtx.strokeStyle = divGrad;
      bgCtx.lineWidth = isOuter ? 2.4 : 1.25;
      bgCtx.stroke();
    }

    // 4. Hit line beneath the 3D SVG arcade buttons + crisp front track edge
    bgCtx.beginPath();
    bgCtx.moveTo(lerpX(0, hitT), hitY);
    bgCtx.lineTo(lerpX(1, hitT), hitY);
    bgCtx.strokeStyle = hw.hitLine;
    bgCtx.lineWidth = 2;
    bgCtx.stroke();

    bgCtx.beginPath();
    bgCtx.moveTo(lerpX(0, 1), bottomY);
    bgCtx.lineTo(lerpX(1, 1), bottomY);
    bgCtx.strokeStyle = isKidsStyle ? hw.outerRail : "rgba(255, 255, 255, 0.26)";
    bgCtx.lineWidth = isKidsStyle ? 3 : 2;
    bgCtx.stroke();
    bgCtx.restore();
  }
}
