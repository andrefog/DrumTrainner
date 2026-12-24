import type { PieceColors } from "../pieces/colors";
import type { PieceId } from "../types/score";
import { laneHitTime, shadeHex, type HighwayMetrics, type Point2D } from "./arcadePads";
import { prefersReducedMotion } from "./skyDecor";

/** Stationary magic spark left behind on the lane floor after a note passes over it. */
export interface FloorSpark {
  x: number;
  y: number;
  age: number;
  maxAge: number;
  size: number;
  color: string;
  twinklePhase: number;
  twinkleSpeed: number;
  isDot: boolean;
}

/** Burst spark particle emitted over pads & notes on impact. */
export interface HitParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

/** Deterministic [0, 1) hash so every note leaves organic, non-repeating magic dust with zero allocations. */
export function fracHash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** Crisp 4-point star used for impact burst particles on fgCtx. */
export function drawStarShape(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
  alpha: number,
) {
  if (alpha < 0.015) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.quadraticCurveTo(cx + r * 0.22, cy - r * 0.22, cx + r, cy);
  ctx.quadraticCurveTo(cx + r * 0.22, cy + r * 0.22, cx, cy + r);
  ctx.quadraticCurveTo(cx - r * 0.22, cy + r * 0.22, cx - r, cy);
  ctx.quadraticCurveTo(cx - r * 0.22, cy - r * 0.22, cx, cy - r);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Crisp tiny star (or fairy-dust speck) rendered directly onto the lane surface, with no circle halo. */
export function drawFloorMagic(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
  alpha: number,
  isDot: boolean,
) {
  if (alpha < 0.015) return;

  if (isDot) {
    ctx.globalAlpha = alpha * 0.85;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.quadraticCurveTo(x + size * 0.22, y - size * 0.22, x + size, y);
  ctx.quadraticCurveTo(x + size * 0.22, y + size * 0.22, x, y + size);
  ctx.quadraticCurveTo(x - size * 0.22, y + size * 0.22, x - size, y);
  ctx.quadraticCurveTo(x - size * 0.22, y - size * 0.22, x, y - size);
  ctx.closePath();
  ctx.fill();
}

const MAX_FLOOR_SPARKS = 260;

function pickMagicColor(noteColor: string, seed: number, isInfantil: boolean): string {
  if (isInfantil) {
    if (seed < 0.34) return "#FFFBEB";
    if (seed < 0.68) return "#FDE047";
    return shadeHex(noteColor, 0.56);
  }
  return seed < 0.45 ? "#FFFFFF" : shadeHex(noteColor, 0.52);
}

/**
 * Persistent residual floor magic + hit burst particle manager owned by Render.
 * Never resets on Play/Pause toggle; resets only when geometry or lane layout changes.
 */
export class FloorMagicController {
  private floorSparks: FloorSpark[] = [];
  private lastStamp = new Map<string, Point2D>();
  private pausedWakeAlpha = 1;
  private particles: HitParticle[] = [];
  private lastBurstTimes: Partial<Record<PieceId, number>> = {};
  private layoutSig = "";

  syncLayout(sig: string) {
    if (this.layoutSig === sig) return;
    this.layoutSig = sig;
    this.floorSparks = [];
    this.lastStamp.clear();
  }

  clear() {
    this.floorSparks = [];
    this.lastStamp.clear();
    this.particles = [];
    this.lastBurstTimes = {};
  }

  stepWake(playing: boolean, dtSec: number): number {
    const target = playing ? 0 : 1;
    this.pausedWakeAlpha += (target - this.pausedWakeAlpha) * Math.min(1, dtSec * 3.0);
    return this.pausedWakeAlpha;
  }

  private pushFloorSpark(spark: FloorSpark) {
    if (this.floorSparks.length >= MAX_FLOOR_SPARKS) {
      this.floorSparks.splice(0, this.floorSparks.length - MAX_FLOOR_SPARKS + 1);
    }
    this.floorSparks.push(spark);
  }

  /** Stamp stationary residual magic on 3D floor + paused wake behind a single active non-muted note. */
  note3D(
    bgCtx: CanvasRenderingContext2D,
    params: {
      key: string;
      noteBeat: number;
      beatsAhead: number;
      visibleBeats: number;
      depthT: number;
      laneIdx: number;
      laneCount: number;
      nx: number;
      ny: number;
      noteSize: number;
      noteColor: string;
      metrics: HighwayMetrics;
      isInfantil: boolean;
      playingNow: boolean;
      wakeAlpha: number;
      tSec: number;
      seenStampKeys: Set<string>;
    },
  ) {
    const {
      key,
      noteBeat,
      beatsAhead,
      visibleBeats,
      depthT,
      laneIdx,
      laneCount,
      nx,
      ny,
      noteSize,
      noteColor,
      metrics,
      isInfantil,
      playingNow,
      wakeAlpha,
      tSec,
      seenStampKeys,
    } = params;
    const persp = Math.pow(Math.max(0, depthT), metrics.perspPow);
    const laneW = Math.max(
      12,
      metrics.lerpX((laneIdx + 1) / laneCount, depthT) - metrics.lerpX(laneIdx / laneCount, depthT),
    );

    // Soft pool of light directly beneath each passing note so it visually touches the floor
    bgCtx.globalAlpha = isInfantil ? 0.22 : 0.13;
    bgCtx.fillStyle = noteColor;
    bgCtx.beginPath();
    bgCtx.ellipse(nx, ny + 2, noteSize * 1.15, noteSize * 0.48, 0, 0, Math.PI * 2);
    bgCtx.fill();

    if (playingNow && depthT >= 0.08 && ny <= metrics.hitY + 2) {
      seenStampKeys.add(key);
      const prev = this.lastStamp.get(key);
      if (!prev) {
        this.lastStamp.set(key, { x: nx, y: ny });
      } else {
        const dx = nx - prev.x;
        const dy = ny - prev.y;
        const dist = Math.hypot(dx, dy);
        const stepDist = 11 + persp * 11;

        // Guard against loop wraps or sudden jumps so no false streak appears across the lane
        if (dy < 0 || dist > 48) {
          this.lastStamp.set(key, { x: nx, y: ny });
        } else if (dist >= stepDist) {
          const stampX = prev.x + (Math.random() - 0.5) * laneW * 0.52;
          const stampY = prev.y + (Math.random() - 0.5) * 4;
          const depthScale = 0.5 + persp * 0.72;
          const maxAge = isInfantil ? 2.0 + Math.random() * 0.95 : 1.55 + Math.random() * 0.85;

          this.pushFloorSpark({
            x: stampX,
            y: stampY,
            age: 0,
            maxAge,
            size: ((isInfantil ? 3.2 : 2.3) + Math.random() * (isInfantil ? 2.8 : 1.5)) * depthScale,
            color: pickMagicColor(noteColor, Math.random(), isInfantil),
            twinklePhase: Math.random() * Math.PI * 2,
            twinkleSpeed: 1.7 + Math.random() * 1.1,
            isDot: false,
          });

          if (isInfantil && Math.random() < 0.42) {
            this.pushFloorSpark({
              x: prev.x + (Math.random() - 0.5) * laneW * 0.62,
              y: prev.y + (Math.random() - 0.5) * 7,
              age: 0,
              maxAge: 1.45 + Math.random() * 0.85,
              size: (1.4 + Math.random() * 1.1) * depthScale,
              color: pickMagicColor(noteColor, Math.random(), isInfantil),
              twinklePhase: Math.random() * Math.PI * 2,
              twinkleSpeed: 1.4 + Math.random() * 0.9,
              isDot: true,
            });
          }

          this.lastStamp.set(key, { x: nx, y: ny });
        }
      }
    }

    // Calm, non-sliding bed of twinkling residual stars behind each note when paused
    if (wakeAlpha > 0.02) {
      const still = prefersReducedMotion();
      const wakeOffsets = [0.16, 0.34, 0.54, 0.78, 1.04];
      for (let k = 0; k < wakeOffsets.length; k++) {
        const sparkAhead = beatsAhead + wakeOffsets[k];
        if (sparkAhead > visibleBeats || sparkAhead < -0.1) continue;
        const sDepthT = (1 - sparkAhead / visibleBeats) * metrics.hitT;
        if (sDepthT < 0.06) continue;
        const sPersp = Math.pow(sDepthT, metrics.perspPow);
        const h1 = fracHash(noteBeat * 13.7 + laneIdx * 5.3 + k * 2.1);
        const h2 = fracHash(noteBeat * 7.9 + laneIdx * 11.1 + k * 4.3);
        const sx = metrics.lerpX((laneIdx + 0.5 + (h1 - 0.5) * 0.56) / laneCount, sDepthT);
        const sy = metrics.lerpY(sDepthT);
        const fadeByDist = Math.pow(1 - k / wakeOffsets.length, 1.25);
        const twinkle = still ? 0.82 : 0.68 + 0.32 * Math.sin(tSec * (1.5 + h2 * 1.0) + h1 * 18);
        const depthFade = Math.min(1, sDepthT * 2.2);
        const alpha = wakeAlpha * fadeByDist * twinkle * depthFade * (isInfantil ? 0.8 : 0.46);
        const sScale = 0.48 + sPersp * 0.74;
        drawFloorMagic(
          bgCtx,
          sx,
          sy,
          ((isInfantil ? 2.8 : 2.1) + h2 * (isInfantil ? 2.4 : 1.4)) * sScale,
          pickMagicColor(noteColor, h2, isInfantil),
          alpha,
          k === 3 && h1 > 0.5,
        );
      }
    }
  }

  /** Stamp stationary residual magic on 2D horizontal lane floor + paused wake behind an active non-muted note. */
  note2D(
    bgCtx: CanvasRenderingContext2D,
    params: {
      key: string;
      noteBeat: number;
      ahead: number;
      visibleBeats: number;
      laneIdx: number;
      x: number;
      y: number;
      hitX: number;
      trackW: number;
      maxX: number;
      laneH: number;
      noteSize: number;
      noteColor: string;
      isInfantil: boolean;
      playingNow: boolean;
      wakeAlpha: number;
      tSec: number;
      seenStampKeys: Set<string>;
    },
  ) {
    const {
      key,
      noteBeat,
      ahead,
      visibleBeats,
      laneIdx,
      x,
      y,
      hitX,
      trackW,
      maxX,
      laneH,
      noteSize,
      noteColor,
      isInfantil,
      playingNow,
      wakeAlpha,
      tSec,
      seenStampKeys,
    } = params;

    // Soft pool of light directly beneath each 2D note
    bgCtx.globalAlpha = isInfantil ? 0.2 : 0.12;
    bgCtx.fillStyle = noteColor;
    bgCtx.beginPath();
    bgCtx.ellipse(x, y, noteSize * 1.15, noteSize * 0.78, 0, 0, Math.PI * 2);
    bgCtx.fill();

    if (playingNow && x >= hitX + 2 && x <= maxX) {
      seenStampKeys.add(key);
      const prev = this.lastStamp.get(key);
      if (!prev) {
        this.lastStamp.set(key, { x, y });
      } else {
        const dx = x - prev.x;
        const dy = y - prev.y;
        const dist = Math.hypot(dx, dy);

        // Guard against loop wraps (2D notes glide leftward, dx < 0)
        if (dx > 0 || dist > 48) {
          this.lastStamp.set(key, { x, y });
        } else if (dist >= 15) {
          const maxSpread = Math.max(4, laneH * 0.28);
          this.pushFloorSpark({
            x: prev.x + (Math.random() - 0.5) * 4,
            y: prev.y + (Math.random() - 0.5) * maxSpread * 2,
            age: 0,
            maxAge: isInfantil ? 1.9 + Math.random() * 0.9 : 1.5 + Math.random() * 0.8,
            size: (isInfantil ? 2.8 : 2.0) + Math.random() * (isInfantil ? 2.4 : 1.4),
            color: pickMagicColor(noteColor, Math.random(), isInfantil),
            twinklePhase: Math.random() * Math.PI * 2,
            twinkleSpeed: 1.7 + Math.random() * 1.1,
            isDot: Math.random() < 0.28,
          });
          this.lastStamp.set(key, { x, y });
        }
      }
    }

    if (wakeAlpha > 0.02) {
      const still = prefersReducedMotion();
      const wakeOffsets = [0.16, 0.34, 0.54, 0.78];
      for (let k = 0; k < wakeOffsets.length; k++) {
        const sparkAhead = ahead + wakeOffsets[k];
        if (sparkAhead > visibleBeats || sparkAhead < 0.02) continue;
        const h1 = fracHash(noteBeat * 13.7 + laneIdx * 5.3 + k * 2.1);
        const h2 = fracHash(noteBeat * 7.9 + laneIdx * 11.1 + k * 4.3);
        const sx = hitX + (sparkAhead / visibleBeats) * trackW;
        const sy = y + (h1 - 0.5) * laneH * 0.52;
        const fadeByDist = Math.pow(1 - k / wakeOffsets.length, 1.25);
        const twinkle = still ? 0.82 : 0.68 + 0.32 * Math.sin(tSec * (1.5 + h2 * 1.0) + h1 * 18);
        const alpha = wakeAlpha * fadeByDist * twinkle * (isInfantil ? 0.76 : 0.44);
        drawFloorMagic(
          bgCtx,
          sx,
          sy,
          (isInfantil ? 2.5 : 1.9) + h2 * (isInfantil ? 2.2 : 1.3),
          pickMagicColor(noteColor, h2, isInfantil),
          alpha,
          k === 2 && h1 > 0.5,
        );
      }
    }
  }

  /** Age & render all stationary residual floor sparks directly on bgCtx. */
  ageAndDrawFloor(
    bgCtx: CanvasRenderingContext2D,
    dtSec: number,
    tSec: number,
    isInfantil: boolean,
    playingNow: boolean,
    seenStampKeys: Set<string>,
  ) {
    const fSparks = this.floorSparks;
    if (fSparks.length > 0) {
      const still = prefersReducedMotion();
      bgCtx.save();
      for (let i = fSparks.length - 1; i >= 0; i--) {
        const sp = fSparks[i];
        sp.age += dtSec;
        if (sp.age >= sp.maxAge) {
          fSparks.splice(i, 1);
          continue;
        }
        const fadeIn = Math.min(1, sp.age / 0.14);
        const lifeLeft = Math.max(0, 1 - (sp.age - 0.14) / Math.max(0.01, sp.maxAge - 0.14));
        const fadeOut = sp.age <= 0.14 ? 1 : Math.pow(lifeLeft, 1.45);
        const twinkle = still ? 0.85 : 0.68 + 0.32 * Math.sin(tSec * sp.twinkleSpeed + sp.twinklePhase);
        const alpha = fadeIn * fadeOut * twinkle * (isInfantil ? 0.88 : 0.56);
        drawFloorMagic(bgCtx, sp.x, sp.y, sp.size, sp.color, alpha, sp.isDot);
      }
      bgCtx.restore();
    }

    if (playingNow && this.lastStamp.size > 0) {
      this.lastStamp.forEach((_, key) => {
        if (!seenStampKeys.has(key)) this.lastStamp.delete(key);
      });
    }
  }

  /** Detect fresh pad strikes and spawn impact star bursts at the pad centers. */
  syncHitBursts(
    hitTimes: Partial<Record<PieceId, number>>,
    lanes: readonly PieceId[],
    centers: ReadonlyMap<PieceId, Point2D>,
    colors: PieceColors,
    enabled: ReadonlySet<PieceId> | null,
    isInfantil: boolean,
  ) {
    if (prefersReducedMotion()) return;
    for (const pid of lanes) {
      const t = laneHitTime(hitTimes, pid);
      const prev = this.lastBurstTimes[pid] ?? 0;
      if (t <= prev) continue;
      this.lastBurstTimes[pid] = t;
      if (enabled && !enabled.has(pid)) continue;
      const center = centers.get(pid);
      if (!center) continue;
      const baseColor = colors[pid];
      const count = isInfantil ? 12 : 9;
      for (let i = 0; i < count; i++) {
        const angle = -Math.PI * (0.1 + Math.random() * 0.8);
        const speed = 1.6 + Math.random() * 3.8;
        this.particles.push({
          x: center.x + (Math.random() - 0.5) * 18,
          y: center.y + (Math.random() - 0.5) * 6,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.8,
          life: 0,
          maxLife: 0.32 + Math.random() * 0.24,
          size: (isInfantil ? 4.2 : 3.2) + Math.random() * 3.4,
          color: i % 3 === 0 ? "#FFFBEB" : i % 3 === 1 ? "#FDE047" : shadeHex(baseColor, 0.35),
        });
      }
      if (this.particles.length > 140) {
        this.particles.splice(0, this.particles.length - 140);
      }
    }
  }

  /** Render & advance hit spark bursts on fgCtx over both pads and notes. */
  ageAndDrawParticles(fgCtx: CanvasRenderingContext2D, dtSec: number) {
    const parts = this.particles;
    if (parts.length === 0) return;
    const step = dtSec * 60;
    for (let i = parts.length - 1; i >= 0; i--) {
      const pt = parts[i];
      pt.life += dtSec;
      if (pt.life >= pt.maxLife) {
        parts.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * step;
      pt.y += pt.vy * step;
      pt.vy += 0.14 * step;
      const alpha = 1 - pt.life / pt.maxLife;
      drawStarShape(fgCtx, pt.x, pt.y, pt.size * (0.6 + alpha * 0.6), pt.color, alpha);
    }
  }
}
