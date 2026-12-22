import type { RollingVisibleStep, RollingWindowResult } from "../engine/rollingLoopWindow";
import type { WaitStatus } from "../engine/waitMode";
import {
  formatHandLabel,
  HAND_VISUAL_COLORS,
  isFootPiece,
  resolveDisplayHand,
  type StickingOrigin,
} from "../notation/sticking";
import type { PieceColors } from "../pieces/colors";
import { PIECES } from "../pieces/mapping";
import type { NoteStyle } from "../prefs/uiPrefs";
import type { ExperienceMode, ThemeDefinition } from "../theme/types";
import type { Hand, Judgment, PieceId } from "../types/score";
import { drawFlamGraceNote } from "../notation/flamDraw";
import { roundRect } from "./helpers";
import { DISABLED_NOTE_ALPHA, isDimmed, type Paint } from "./paint";
import {
  computeRollingTimelineMetrics,
  rollingTimeToX,
  type RollingTimelineMetrics,
} from "./rollingTimeline";
import type { RenderSoftHud } from "./soft";

/** Staff offsets in units of the staff gap. Missing pieces fall on the middle line. */
const STAFF_FACTOR: Record<string, number> = {
  crash: -1,
  hihat_closed: -0.5,
  hihat_open: -0.5,
  hihat_pedal: -0.5,
  ride: 0,
  tom_high: 0.5,
  tom_mid: 1,
  snare: 1.5,
  tom_floor: 2.5,
  kick: 3.5,
};

export type RollingStaffMetrics = RollingTimelineMetrics & {
  readonly staffTop: number;
  readonly gap: number;
};

/**
 * Pure layout calculation for the 5-line rolling percussion staff (zero DOM reads).
 * Derives horizontal coordinates from `computeRollingTimelineMetrics` so every note
 * and marker aligns vertically pixel-for-pixel with the top 2D rolling highway.
 */
export function computeRollingStaffMetrics(w: number, h: number, bpm: number): RollingStaffMetrics {
  const safeH = Math.max(118, h);
  const timeline = computeRollingTimelineMetrics(w, bpm);
  const gap = Math.max(10.5, Math.min(20, Math.round(safeH * 0.088)));
  const staffTop = Math.round((safeH - gap * 4) * 0.44);

  return {
    ...timeline,
    staffTop,
    gap,
  };
}

export type RollingPracticeStaffDrawInput = {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  nowMs: number;
  window: RollingWindowResult;
  status: WaitStatus;
  waitingInstanceId: string | null;
  armedInstanceId: string | null;
  hitFlash: number;
  hitFlashColor: string | null;
  colored: boolean;
  colors: PieceColors;
  enabled: ReadonlySet<PieceId> | null;
  noteStyle: NoteStyle;
  experienceMode: ExperienceMode;
  themeDef: ThemeDefinition;
  showSticking: boolean;
  useUniversalStickingNotation: boolean;
  leftHanded: boolean;
  resolveNoteHand?: (
    absBeat: number,
    piece: PieceId,
    fallbackHand?: Hand,
    fallbackOrigin?: StickingOrigin,
  ) => { hand?: Hand; origin?: StickingOrigin };
  metrics: RollingStaffMetrics;
};

export function staffY(pieceId: string, staffTop: number, gap: number): number {
  const factor = STAFF_FACTOR[pieceId];
  return staffTop + gap * (factor == null ? 2 : factor);
}

/**
 * High-legibility 60 FPS Canvas 2D rolling 5-line percussion staff for Practice / Learn ("Treinar / Aprender").
 * Reads ALL colors exclusively from `themeDef` in memory (zero `getComputedStyle()` inside rAF).
 * Renders continuous loop cycles spliced seamlessly with cycle-boundary double barlines + Loop badges,
 * and preserves per-cycle `instanceId` judgment feedback as notes glide to the left of the fixed Hit Line.
 */
export function drawRollingPracticeStaff(input: RollingPracticeStaffDrawInput) {
  const {
    ctx,
    w,
    h,
    nowMs,
    window: win,
    status,
    waitingInstanceId,
    armedInstanceId,
    hitFlash,
    hitFlashColor,
    colored,
    colors,
    enabled,
    noteStyle,
    experienceMode,
    themeDef,
    showSticking,
    useUniversalStickingNotation,
    leftHanded,
    resolveNoteHand,
    metrics,
  } = input;

  const { staffTop, gap, hitX } = metrics;
  const staff = themeDef.staff;
  const judge = themeDef.judgement;
  const staffBot = staffTop + gap * 4;
  const isDark = themeDef.colorScheme === "dark";
  const isKids = experienceMode === "kids";

  // 1. Clean paper backdrop + subtle runoff shade to the left of Hit Line
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = staff.paperBg;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.fillStyle = isDark ? "rgba(2, 6, 23, 0.28)" : "rgba(15, 23, 42, 0.045)";
  ctx.fillRect(0, 0, hitX, h);
  ctx.restore();

  // 2. Five percussion staff lines & neutral percussion clef on far left
  const staffLeft = 14;
  const staffRight = Math.max(staffLeft + 40, w - 12);
  drawStaffLines(ctx, staffTop, gap, staffLeft, staffRight, staff.lineColor, 1.4);
  drawClef(ctx, staffTop, gap, staff.noteheadColor, staffLeft + 4);

  // 3. Continuous barlines, beat guides, and cycle-boundary ("Loop N") seams using shared rollingTimeToX
  const nowTimeSec = win.continuousTimeSec;
  for (const marker of win.markers) {
    const x = rollingTimeToX(marker.absTimeSec, nowTimeSec, metrics);
    if (x < 34 || x > w + 32) continue;

    if (marker.kind === "beat") {
      ctx.save();
      ctx.strokeStyle = staff.lineColor;
      ctx.globalAlpha = isDark ? 0.2 : 0.16;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(x, staffTop);
      ctx.lineTo(x, staffBot);
      ctx.stroke();
      ctx.restore();
      continue;
    }

    if (marker.kind === "cycle-boundary") {
      drawCycleBoundarySeam(
        ctx,
        x,
        staffTop,
        staffBot,
        gap,
        marker.cycle + 1,
        marker.barNumber,
        themeDef,
        isDark,
      );
      continue;
    }

    // Regular barline
    ctx.save();
    ctx.strokeStyle = staff.barLineColor;
    ctx.globalAlpha = 0.78;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, staffTop - 2);
    ctx.lineTo(x, staffBot + 2);
    ctx.stroke();

    if (marker.barNumber != null) {
      drawBarPill(ctx, x, staffTop - gap * 1.45, `Comp. ${marker.barNumber}`, themeDef, false);
    }
    ctx.restore();
  }

  // 4. Fixed Hit Line on the left (vertically aligned with the 2D highway Hit Line above)
  const pulsePhase = 0.5 + 0.5 * Math.sin(nowMs * 0.0075);
  const highlightActive = status === "armed" || status === "waiting";
  drawStaffHitLine(
    ctx,
    hitX,
    staffTop,
    staffBot,
    gap,
    staff.playheadColor,
    highlightActive ? pulsePhase : 0,
    hitFlash,
    hitFlashColor,
  );

  // 5. Continuously spliced notes across cycles (exact same rollingTimeToX as top 2D highway)
  const fadeStartX = Math.max(54, hitX * 0.5);
  const minVisibleX = 36;

  for (const item of win.steps) {
    const x = rollingTimeToX(item.absTimeSec, nowTimeSec, metrics);
    if (x < minVisibleX || x > w + 36) continue;

    const runoffAlpha =
      x >= fadeStartX
        ? 1
        : Math.max(0, Math.min(1, (x - minVisibleX) / Math.max(1, fadeStartX - minVisibleX)));
    if (runoffAlpha <= 0.02) continue;

    const isTargetStep =
      (status === "armed" && armedInstanceId === item.instanceId) ||
      (status === "waiting" && waitingInstanceId === item.instanceId);

    drawRollingStep(ctx, item, x, {
      staffTop,
      gap,
      runoffAlpha,
      isTargetStep,
      pulsePhase,
      colored,
      colors,
      enabled,
      noteStyle,
      isKids,
      isDark,
      themeDef,
      judgeColors: judge,
      showSticking,
      useUniversalStickingNotation,
      leftHanded,
      resolveNoteHand,
    });
  }
}

function drawCycleBoundarySeam(
  ctx: CanvasRenderingContext2D,
  x: number,
  staffTop: number,
  staffBot: number,
  gap: number,
  loopNumber: number,
  barNumber: number | null,
  themeDef: ThemeDefinition,
  isDark: boolean,
) {
  const accent = themeDef.brand.primary;
  ctx.save();

  // Subtle vertical band marking the loop seam without cluttering the notes
  ctx.fillStyle = accent;
  ctx.globalAlpha = isDark ? 0.14 : 0.09;
  ctx.fillRect(x - 5, staffTop - gap * 0.4, 10, staffBot - staffTop + gap * 0.8);

  // Double vertical barline (thin left + bold right)
  ctx.globalAlpha = 0.92;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x - 3.5, staffTop - 3);
  ctx.lineTo(x - 3.5, staffBot + 3);
  ctx.stroke();

  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x + 1.5, staffTop - 3);
  ctx.lineTo(x + 1.5, staffBot + 3);
  ctx.stroke();

  // Classic musical repeat dots in the two middle spaces
  ctx.fillStyle = accent;
  const dotR = Math.max(2, gap * 0.12);
  ctx.beginPath();
  ctx.arc(x + 7, staffTop + gap * 1.5, dotR, 0, Math.PI * 2);
  ctx.arc(x + 7, staffTop + gap * 2.5, dotR, 0, Math.PI * 2);
  ctx.fill();

  const label = barNumber != null ? `Loop ${loopNumber} · C.${barNumber}` : `Loop ${loopNumber}`;
  drawBarPill(ctx, x, staffTop - gap * 1.45, label, themeDef, true);
  ctx.restore();
}

function drawBarPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  themeDef: ThemeDefinition,
  accented: boolean,
) {
  ctx.save();
  ctx.font = accented
    ? "800 11px system-ui, -apple-system, Segoe UI, sans-serif"
    : "700 11px system-ui, -apple-system, Segoe UI, sans-serif";
  const metrics = ctx.measureText(text);
  const padX = 7;
  const boxW = Math.ceil(metrics.width) + padX * 2;
  const boxH = 20;
  const boxX = x + 4;
  const boxY = y - boxH * 0.5;

  ctx.globalAlpha = 0.96;
  ctx.fillStyle = accented ? themeDef.brand.primary : themeDef.controls.secondaryBg;
  roundRect(ctx, boxX, boxY, boxW, boxH, 999);
  ctx.fill();

  if (!accented) {
    ctx.strokeStyle = themeDef.controls.secondaryBorder;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  ctx.fillStyle = accented ? themeDef.text.onPrimary : themeDef.controls.secondaryText;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(text, boxX + padX, y + 0.5);
  ctx.restore();
}

function drawStaffHitLine(
  ctx: CanvasRenderingContext2D,
  hitX: number,
  staffTop: number,
  staffBot: number,
  gap: number,
  playheadColor: string,
  pulsePhase: number,
  hitFlash: number,
  hitFlashColor: string | null,
) {
  const top = staffTop - gap * 1.25;
  const bot = staffBot + gap * 1.25;

  ctx.save();
  // Soft target column halo behind the Hit Line
  ctx.fillStyle = playheadColor;
  ctx.globalAlpha = 0.08 + pulsePhase * 0.1 + hitFlash * 0.16;
  ctx.fillRect(hitX - 14, top, 28, bot - top);

  // Main Hit Line
  ctx.globalAlpha = 0.92;
  ctx.strokeStyle = playheadColor;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(hitX, top);
  ctx.lineTo(hitX, bot);
  ctx.stroke();

  // Top & bottom diamond caps so the Hit Line reads clearly in peripheral vision
  ctx.fillStyle = playheadColor;
  const d = 5.5;
  ctx.beginPath();
  ctx.moveTo(hitX, top - d);
  ctx.lineTo(hitX + d, top);
  ctx.lineTo(hitX, top + d);
  ctx.lineTo(hitX - d, top);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(hitX, bot - d);
  ctx.lineTo(hitX + d, bot);
  ctx.lineTo(hitX, bot + d);
  ctx.lineTo(hitX - d, bot);
  ctx.closePath();
  ctx.fill();

  // Strike flash burst on Hit Line
  if (hitFlash > 0.03) {
    ctx.globalAlpha = Math.min(0.9, hitFlash * 0.85);
    ctx.strokeStyle = hitFlashColor ?? playheadColor;
    ctx.lineWidth = 5 + hitFlash * 3;
    ctx.beginPath();
    ctx.moveTo(hitX, top);
    ctx.lineTo(hitX, bot);
    ctx.stroke();
  }
  ctx.restore();
}

function judgmentColorFor(judgment: Judgment, judge: ThemeDefinition["judgement"]): string {
  if (judgment === "perfect") return judge.perfect;
  if (judgment === "good") return judge.good;
  if (judgment === "poor") return judge.poor;
  return judge.miss;
}

function drawRollingStep(
  ctx: CanvasRenderingContext2D,
  item: RollingVisibleStep,
  x: number,
  opts: {
    staffTop: number;
    gap: number;
    runoffAlpha: number;
    isTargetStep: boolean;
    pulsePhase: number;
    colored: boolean;
    colors: PieceColors;
    enabled: ReadonlySet<PieceId> | null;
    noteStyle: NoteStyle;
    isKids: boolean;
    isDark: boolean;
    themeDef: ThemeDefinition;
    judgeColors: ThemeDefinition["judgement"];
    showSticking: boolean;
    useUniversalStickingNotation: boolean;
    leftHanded: boolean;
    resolveNoteHand?: RollingPracticeStaffDrawInput["resolveNoteHand"];
  },
) {
  const {
    staffTop,
    gap,
    runoffAlpha,
    isTargetStep,
    pulsePhase,
    colored,
    colors,
    enabled,
    noteStyle,
    isKids,
    themeDef,
    judgeColors,
    showSticking,
    useUniversalStickingNotation,
    leftHanded,
    resolveNoteHand,
  } = opts;
  const staff = themeDef.staff;
  const scale = Math.max(0.85, Math.min(1.3, gap / 18));

  for (const note of item.step.notes) {
    const piece = PIECES[note.piece];
    if (!piece) continue;
    const y = staffY(note.piece, staffTop, gap);
    const dimmed = !note.required || isDimmed(enabled, note.piece);

    const voiceJudge = item.pieceJudgments.get(note.piece)?.judgment ?? (item.judged ? item.judgment : null);
    const isPartialHit = !item.judged && item.partialPieces.has(note.piece);
    const effectiveJudge: Judgment | null = dimmed ? null : (voiceJudge ?? (isPartialHit ? "perfect" : null));
    const isMiss = effectiveJudge === "miss";
    const isHit = effectiveJudge != null && !isMiss;
    const isTargetNote = isTargetStep && !dimmed && !isHit && !isMiss;

    const baseColor = colored ? (colors[note.piece] ?? piece.color) : staff.noteheadColor;
    const noteColor = effectiveJudge ? judgmentColorFor(effectiveJudge, judgeColors) : baseColor;

    ctx.save();
    ctx.globalAlpha = (dimmed ? DISABLED_NOTE_ALPHA : isMiss ? 0.72 : 1) * runoffAlpha;

    // Pulsing target ring when armed or waiting right on the Hit Line
    if (isTargetNote) {
      ctx.save();
      ctx.strokeStyle = staff.playheadColor;
      ctx.fillStyle = staff.playheadColor;
      ctx.globalAlpha = (0.16 + pulsePhase * 0.16) * runoffAlpha;
      ctx.beginPath();
      ctx.arc(x, y, 16 * scale + pulsePhase * 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = (0.72 + pulsePhase * 0.28) * runoffAlpha;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(x, y, 14 * scale + pulsePhase * 2.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Per-instance judgment glow halo (stays attached as the note glides left of the Hit Line!)
    if (isHit && effectiveJudge) {
      ctx.save();
      ctx.fillStyle = noteColor;
      ctx.globalAlpha = 0.24 * runoffAlpha;
      ctx.beginPath();
      ctx.arc(x, y, 14.5 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = noteColor;
      ctx.globalAlpha = 0.78 * runoffAlpha;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 13 * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Ledger line for crash above the 5-line staff
    const factor = STAFF_FACTOR[note.piece] ?? 2;
    if (factor <= -1) {
      ctx.strokeStyle = staff.lineColor;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x - 13 * scale, staffTop - gap);
      ctx.lineTo(x + 13 * scale, staffTop - gap);
      ctx.stroke();
    }

    // Always render clean standard percussion notation on the 5-line staff (filled noteheads for drums, X for cymbals)
    void noteStyle;
    if (note.graceHand && note.piece !== "kick") {
      const cymbal =
        note.piece === "ride" ||
        note.piece === "crash" ||
        note.piece.includes("hihat");
      drawFlamGraceNote(ctx, x, y, 8.5 * scale, noteColor, { cymbal, stemHeight: gap * 1.7 });
    }
    drawStaffNoteSymbol(ctx, note.piece, x, y, gap, scale, noteColor);

    // Crisp red X cross for missed notes gliding past Hit Line
    if (isMiss) {
      ctx.save();
      ctx.globalAlpha = 0.94 * runoffAlpha;
      ctx.strokeStyle = judgeColors.miss;
      ctx.lineWidth = 2.8;
      ctx.lineCap = "round";
      const r = 11 * scale;
      ctx.beginPath();
      ctx.moveTo(x - r, y - r);
      ctx.lineTo(x + r, y + r);
      ctx.moveTo(x + r, y - r);
      ctx.lineTo(x - r, y + r);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  // Optional sticking badges (R/L or D/E) cleanly beneath the 5-line staff
  if (showSticking) {
    const seen = new Set<Hand>();
    let row = 0;
    for (const note of item.step.notes) {
      if (isFootPiece(note.piece)) continue;
      const resolved = resolveNoteHand
        ? resolveNoteHand(item.step.absBeat, note.piece, note.hand, note.stickingOrigin)
        : { hand: note.hand, origin: note.stickingOrigin };
      if (!resolved.hand || seen.has(resolved.hand)) continue;
      seen.add(resolved.hand);

      const displayHand = resolveDisplayHand(resolved.hand, leftHanded);
      const label = formatHandLabel(resolved.hand, {
        useUniversalNotation: useUniversalStickingNotation,
        leftHanded,
      });
      const isAuto = resolved.origin === "auto";
      const markY = staffTop + gap * 4 + gap * (1.15 + row * 0.9);
      ctx.save();
      ctx.globalAlpha = (isAuto ? 0.78 : 1) * runoffAlpha;
      if (isKids) {
        const hc = HAND_VISUAL_COLORS[displayHand];
        const bw = 20;
        const bh = 18;
        ctx.fillStyle = hc.bg;
        roundRect(ctx, x - bw / 2, markY - bh / 2, bw, bh, 6);
        ctx.fill();
        ctx.strokeStyle = isAuto ? "#ffffff" : hc.border;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.font = "900 11px Fredoka, system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, x, markY + 0.5);
      } else {
        ctx.fillStyle = displayHand === "R" ? staff.stickingR : staff.stickingL;
        ctx.font = `${isAuto ? "italic " : ""}800 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, x, markY);
      }
      ctx.restore();
      row += 1;
      if (row >= 2) break;
    }
  }
}

function drawStaffNoteSymbol(
  ctx: CanvasRenderingContext2D,
  pieceId: PieceId,
  x: number,
  y: number,
  gap: number,
  scale: number,
  color: string,
) {
  const piece = PIECES[pieceId];
  if (!piece) return;
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  const isX =
    piece.kind.includes("cymbal") ||
    pieceId === "ride" ||
    pieceId === "crash" ||
    pieceId.includes("hihat");

  if (isX) {
    const r = 7.2 * scale;
    ctx.lineWidth = 2.4 * scale;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x - r, y - r);
    ctx.lineTo(x + r, y + r);
    ctx.moveTo(x + r, y - r);
    ctx.lineTo(x - r, y + r);
    ctx.stroke();

    // Stem up for cymbals/hi-hat
    ctx.lineWidth = 1.7 * scale;
    ctx.beginPath();
    ctx.moveTo(x + r * 0.9, y);
    ctx.lineTo(x + r * 0.9, y - gap * 1.65);
    ctx.stroke();

    if (pieceId === "hihat_open") {
      ctx.beginPath();
      ctx.arc(x, y - r - 6 * scale, 3.6 * scale, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (pieceId === "hihat_pedal") {
      ctx.beginPath();
      ctx.moveTo(x - 6 * scale, y + r + 5 * scale);
      ctx.lineTo(x + 6 * scale, y + r + 5 * scale);
      ctx.stroke();
    }
    if (pieceId === "crash") {
      ctx.beginPath();
      ctx.moveTo(x - 10 * scale, y - r - 4 * scale);
      ctx.lineTo(x + 10 * scale, y - r - 8 * scale);
      ctx.stroke();
    }
    return;
  }

  ctx.beginPath();
  ctx.ellipse(x, y, 8.5 * scale, 6.2 * scale, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 1.8 * scale;
  const stemDown = pieceId === "kick";
  ctx.beginPath();
  if (stemDown) {
    ctx.moveTo(x - 7.8 * scale, y);
    ctx.lineTo(x - 7.8 * scale, y + gap * 1.9);
  } else {
    ctx.moveTo(x + 7.8 * scale, y);
    ctx.lineTo(x + 7.8 * scale, y - gap * 1.9);
  }
  ctx.stroke();
}

export function drawStaffScroll(paint: Paint) {
  const { ctx, w, h, beat, judge, loop, themeDef } = paint;
  const staff = themeDef.staff;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = staff.paperBg;
  ctx.fillRect(0, 0, w, h);

  const staffTop = h * 0.28;
  const gap = Math.min(18, h * 0.04);
  const hitX = w * 0.2;
  const vis = paint.visibleBeats;
  const pxPerBeat = (w - hitX - 30) / vis;

  drawStaffLines(ctx, staffTop, gap, 40, w - 20, staff.lineColor, 1.5);
  drawClef(ctx, staffTop, gap, staff.noteheadColor);

  ctx.strokeStyle = staff.playheadColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(hitX, staffTop - gap);
  ctx.lineTo(hitX, staffTop + gap * 5);
  ctx.stroke();

  for (const note of loop.active) {
    if (note.hit) continue;
    const ahead = note.beat - beat;
    const x = hitX + ahead * pxPerBeat;
    if (x < 60 || x > w + 20) continue;
    drawStaffNote(ctx, note, x, staffTop, gap, paint.colored, paint.enabled, paint.colors);
  }

  let flash = 0;
  let flashColor = "#111";
  for (const [id, amount] of Object.entries(judge.pieceFlash)) {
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

export function drawUpperStaff(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  beat: number,
  paint: Pick<Paint, "clock" | "loop" | "enabled" | "colors" | "themeDef">,
  soft: RenderSoftHud,
) {
  const { clock, loop, themeDef } = paint;
  if (!loop.score) return;
  const staff = themeDef.staff;
  ctx.clearRect(0, 0, w, h);

  const absBar = Math.floor(beat / clock.beatsPerBar);
  const { section, localBar } = loop.sectionAtBar(absBar);
  const notes = loop.notesForLocalBar(localBar);
  const beatInBar = beat % clock.beatsPerBar;

  const staffTop = 22;
  const gap = 8;
  const left = 70;
  const right = w - 24;
  const width = right - left;

  drawStaffLines(ctx, staffTop, gap, left, right, staff.lineColor, 1);

  ctx.font = "700 11px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  for (let b = 0; b < 4; b++) {
    const x = left + ((b + 0.05) / 4) * width;
    const active = Math.floor(beatInBar) === b;
    ctx.fillStyle = active ? staff.barLineColor : staff.restColor;
    ctx.fillText(String(b + 1), x, 14);
    if (active) ctx.fillRect(x - 8, staffTop + gap * 4 + 6, 16, 3);
  }

  for (const pn of notes) {
    const x = left + (pn.t / 4) * width;
    drawStaffNote(ctx, { piece: pn.piece, missed: false }, x, staffTop, gap, true, paint.enabled, paint.colors);
  }

  soft.onSectionLabel?.(
    `Seção: ${section.name} · compasso ${localBar - section.startBar + 1}/${section.barCount}`,
  );
}

function drawStaffLines(
  ctx: CanvasRenderingContext2D,
  staffTop: number,
  gap: number,
  left: number,
  right: number,
  color = "#1a1a1a",
  width = 1.5,
) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  for (let i = 0; i < 5; i++) {
    const y = staffTop + i * gap;
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(right, y);
    ctx.stroke();
  }
}

function drawClef(
  ctx: CanvasRenderingContext2D,
  staffTop: number,
  gap: number,
  color = "#222",
  clefX = 48,
) {
  ctx.fillStyle = color;
  const clefTop = staffTop + gap;
  const clefBot = staffTop + gap * 3;
  ctx.fillRect(clefX, clefTop, 5, clefBot - clefTop);
  ctx.fillRect(clefX + 9, clefTop, 5, clefBot - clefTop);
}

function drawStaffNote(
  ctx: CanvasRenderingContext2D,
  note: { piece: string; missed: boolean; ignored?: boolean },
  x: number,
  staffTop: number,
  gap: number,
  colored: boolean,
  enabled: ReadonlySet<PieceId> | null,
  colors: PieceColors,
) {
  const piece = PIECES[note.piece as keyof typeof PIECES];
  if (!piece) return;
  const y = staffY(note.piece, staffTop, gap);
  const col = colored ? (colors?.[note.piece as PieceId] ?? piece.color) : "#111";
  ctx.save();
  if (note.ignored || isDimmed(enabled, note.piece)) ctx.globalAlpha = DISABLED_NOTE_ALPHA;
  else if (note.missed) ctx.globalAlpha = 0.35;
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
    if (note.piece === "hihat_pedal") {
      ctx.beginPath();
      ctx.moveTo(x - 6, y + 12);
      ctx.lineTo(x + 6, y + 12);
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
