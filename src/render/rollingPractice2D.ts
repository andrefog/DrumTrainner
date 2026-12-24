import type { RollingVisibleStep, RollingWindowResult } from "../engine/rollingLoopWindow";
import type { WaitStatus } from "../engine/waitMode";
import type { StickingOrigin } from "../notation/sticking";
import type { PieceColors } from "../pieces/colors";
import { PIECES } from "../pieces/mapping";
import type { NoteStyle } from "../prefs/uiPrefs";
import type { ExperienceMode, ThemeDefinition } from "../theme/types";
import type { Hand, Judgment, PieceId } from "../types/score";
import { drawStyledNote } from "./glyphs";
import { drawHandBadge } from "./handBadge";
import { roundRect } from "./helpers";
import { drawMissedCross } from "./missedNote";
import { drawGlowPad } from "./notePad";
import { drawHatAccent, drawPieceShape } from "./noteShape";
import { DISABLED_NOTE_ALPHA, isDimmed } from "./paint";
import { drawDrumPieceIcon, noteIconSize } from "./pieceIconImage";
import { rollingTimeToX, type RollingTimelineMetrics } from "./rollingTimeline";
import { mixHex, rgba, stagePalette } from "./stageLook";

export type RollingPractice2DDrawInput = {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  nowMs: number;
  rows: readonly PieceId[];
  window: RollingWindowResult;
  timeline: RollingTimelineMetrics;
  status: WaitStatus;
  waitingInstanceId: string | null;
  armedInstanceId: string | null;
  pendingPieces: readonly PieceId[];
  pieceFlashes: Readonly<Partial<Record<PieceId, number>>>;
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
};

/**
 * Top-layer 60 FPS Canvas 2D rolling drum highway for Practice / Learn ("Treinar / Aprender").
 *
 * Reuses the exact same 2D note visual primitives as the main game (`melodics.ts`, `notePad.ts`,
 * `noteShape.ts`, `pieceIconImage.ts`, `handBadge.ts`, `missedNote.ts`), reads ALL colors strictly
 * from `themeDef` in memory (zero `getComputedStyle()` inside rAF), and uses the exact shared
 * `RollingTimelineMetrics` so every note, barline, and `Loop N` seam aligns vertically pixel-for-pixel
 * with the 5-line percussion staff canvas rendered underneath.
 */
export function drawRolling2DLanes(input: RollingPractice2DDrawInput) {
  const {
    ctx,
    w,
    h,
    nowMs,
    rows,
    window: win,
    timeline,
    status,
    waitingInstanceId,
    armedInstanceId,
    pendingPieces,
    pieceFlashes,
    colors,
    enabled,
    noteStyle,
    experienceMode,
    themeDef,
    showSticking,
    useUniversalStickingNotation,
    leftHanded,
    resolveNoteHand,
  } = input;

  ctx.clearRect(0, 0, w, h);
  if (rows.length === 0 || w < 2 || h < 2) return;

  const palette = stagePalette(themeDef.id);
  const hw = themeDef.highway;
  const judgeColors = themeDef.judgement;
  const isKids = experienceMode === "kids";
  const isDark = themeDef.colorScheme === "dark";
  const hitX = timeline.hitX;

  // 1. Track gradient background driven directly by ThemeDefinition in memory
  const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
  bgGrad.addColorStop(0, hw.trackGradTop);
  bgGrad.addColorStop(0.52, hw.trackGradMid);
  bgGrad.addColorStop(1, hw.trackGradBottom);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // Reserve a slim top ruler strip for Comp. N / Loop N badges aligned with the markers below
  const rulerH = 24;
  const lanesTop = rulerH;
  const lanesH = Math.max(1, h - lanesTop);
  const rowH = lanesH / rows.length;

  ctx.fillStyle = isDark ? "rgba(8, 12, 24, 0.52)" : "rgba(15, 23, 42, 0.24)";
  ctx.fillRect(0, 0, w, rulerH);

  // Build O(1) row index lookup without allocating a Map inside rAF by scanning small `rows` (<= 9 items)
  const pulsePhase = 0.5 + 0.5 * Math.sin(nowMs * 0.0075);

  // 2. Horizontal colored piece lanes + subtle left runoff gutter
  for (let i = 0; i < rows.length; i++) {
    const id = rows[i];
    const dim = isDimmed(enabled, id);
    const y0 = lanesTop + i * rowH;
    const voiceColor = resolveVoiceColor(id, colors, themeDef);
    const awaiting =
      (status === "armed" || status === "waiting") && pendingPieces.includes(id);

    // Active track to the right of hitX
    const baseAlpha = dim
      ? palette.dimLaneAlpha
      : awaiting
        ? Math.min(0.62, palette.rowAlpha + 0.14 + pulsePhase * 0.08)
        : palette.rowAlpha;
    ctx.fillStyle = rgba(voiceColor, baseAlpha);
    ctx.fillRect(hitX, y0, Math.max(0, w - hitX), rowH);

    // Translucent left runoff gutter (0..hitX) so freshly judged/missed notes remain clear
    ctx.fillStyle = rgba(voiceColor, (dim ? palette.dimLaneAlpha : palette.rowAlpha) * 0.34);
    ctx.fillRect(0, y0, hitX, rowH);

    // Row divider
    ctx.strokeStyle = palette.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, y0 + rowH);
    ctx.lineTo(w, y0 + rowH);
    ctx.stroke();
  }

  // 3. Synchronized beat guides, barlines, and Loop N cycle-boundary seams
  const nowTimeSec = win.continuousTimeSec;
  for (const marker of win.markers) {
    const x = rollingTimeToX(marker.absTimeSec, nowTimeSec, timeline);
    if (x < 4 || x > w + 24) continue;

    if (marker.kind === "beat") {
      ctx.save();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(x, lanesTop);
      ctx.lineTo(x, h);
      ctx.stroke();
      ctx.restore();
      continue;
    }

    if (marker.kind === "cycle-boundary") {
      draw2DCycleSeam(ctx, x, lanesTop, h, rulerH, marker.cycle + 1, marker.barNumber, themeDef);
      continue;
    }

    // Regular barline
    ctx.save();
    ctx.strokeStyle = isKids ? "rgba(255, 241, 168, 0.62)" : "rgba(125, 211, 252, 0.48)";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x, lanesTop);
    ctx.lineTo(x, h);
    ctx.stroke();
    if (marker.barNumber != null) {
      draw2DRulerPill(ctx, x + 5, rulerH * 0.5, `Comp. ${marker.barNumber}`, themeDef, false);
    }
    ctx.restore();
  }

  // 4. Fixed Hit Line on the left + target rings on each lane row
  const highlightActive = status === "armed" || status === "waiting";
  ctx.save();
  ctx.fillStyle = hw.hitLine;
  ctx.globalAlpha = 0.09 + (highlightActive ? pulsePhase * 0.1 : 0);
  ctx.fillRect(hitX - 16, lanesTop, 32, lanesH);

  ctx.globalAlpha = 0.94;
  ctx.strokeStyle = hw.hitLine;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(hitX, lanesTop);
  ctx.lineTo(hitX, h);
  ctx.stroke();
  ctx.restore();

  for (let i = 0; i < rows.length; i++) {
    const id = rows[i];
    const flash = pieceFlashes[id] ?? 0;
    const cy = lanesTop + i * rowH + rowH * 0.5;
    const dim = isDimmed(enabled, id);
    const awaiting =
      (status === "armed" || status === "waiting") && pendingPieces.includes(id);
    const voiceColor = resolveVoiceColor(id, colors, themeDef);
    const color = dim ? mixHex(voiceColor, palette.dimToward, 0.35) : voiceColor;

    ctx.save();
    ctx.fillStyle = color;
    ctx.globalAlpha = (dim ? 0.25 : 0.54) + flash * 0.42 + (awaiting ? pulsePhase * 0.22 : 0);
    ctx.beginPath();
    ctx.arc(hitX, cy, 8 + flash * 8 + (awaiting ? pulsePhase * 3 : 0), 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = (dim ? 0.14 : 0.26) + flash * 0.34 + (awaiting ? pulsePhase * 0.2 : 0);
    ctx.beginPath();
    ctx.arc(hitX, cy, 16 + flash * 10 + (awaiting ? pulsePhase * 4 : 0), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 5. Continuously spliced 2D notes across cycles (preserving per-instance judgment feedback left of Hit Line)
  const fadeStartX = Math.max(26, hitX * 0.44);
  const minVisibleX = 6;

  for (const item of win.steps) {
    const x = rollingTimeToX(item.absTimeSec, nowTimeSec, timeline);
    if (x < minVisibleX || x > w + 42) continue;

    const runoffAlpha =
      x >= fadeStartX
        ? 1
        : Math.max(0, Math.min(1, (x - minVisibleX) / Math.max(1, fadeStartX - minVisibleX)));
    if (runoffAlpha <= 0.02) continue;

    const isTargetStep =
      (status === "armed" && armedInstanceId === item.instanceId) ||
      (status === "waiting" && waitingInstanceId === item.instanceId);

    draw2DRollingStep(ctx, item, x, rows, lanesTop, rowH, {
      runoffAlpha,
      isTargetStep,
      pulsePhase,
      colors,
      enabled,
      noteStyle,
      isKids,
      themeDef,
      paletteDimToward: palette.dimToward,
      judgeColors,
      showSticking,
      useUniversalStickingNotation,
      leftHanded,
      resolveNoteHand,
    });
  }
}

function draw2DCycleSeam(
  ctx: CanvasRenderingContext2D,
  x: number,
  lanesTop: number,
  h: number,
  rulerH: number,
  loopNumber: number,
  barNumber: number | null,
  themeDef: ThemeDefinition,
) {
  const accent = themeDef.brand.primary;
  ctx.save();

  ctx.fillStyle = accent;
  ctx.globalAlpha = 0.14;
  ctx.fillRect(x - 5, lanesTop, 10, h - lanesTop);

  ctx.globalAlpha = 0.92;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x - 3, lanesTop);
  ctx.lineTo(x - 3, h);
  ctx.stroke();

  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x + 1.5, lanesTop);
  ctx.lineTo(x + 1.5, h);
  ctx.stroke();

  const label = barNumber != null ? `Loop ${loopNumber} · C.${barNumber}` : `Loop ${loopNumber}`;
  draw2DRulerPill(ctx, x + 6, rulerH * 0.5, label, themeDef, true);
  ctx.restore();
}

function draw2DRulerPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  themeDef: ThemeDefinition,
  accented: boolean,
) {
  ctx.save();
  ctx.font = accented
    ? "800 10.5px system-ui, -apple-system, Segoe UI, sans-serif"
    : "700 10.5px system-ui, -apple-system, Segoe UI, sans-serif";
  const w = Math.ceil(ctx.measureText(text).width) + 12;
  const h = 17;
  ctx.globalAlpha = 0.95;
  ctx.fillStyle = accented ? themeDef.brand.primary : "rgba(15, 23, 42, 0.52)";
  roundRect(ctx, x, y - h * 0.5, w, h, 999);
  ctx.fill();

  ctx.fillStyle = accented ? themeDef.text.onPrimary : "#f8fafc";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + 6, y + 0.5);
  ctx.restore();
}

function resolveVoiceColor(piece: PieceId, colors: PieceColors, themeDef: ThemeDefinition): string {
  const fromTheme =
    piece === "hihat_pedal"
      ? themeDef.highway.voices.hihat_closed
      : themeDef.highway.voices[piece];
  return colors[piece] ?? fromTheme ?? PIECES[piece]?.color ?? "#38bdf8";
}

function judgmentColorFor(judgment: Judgment, judge: ThemeDefinition["judgement"]): string {
  if (judgment === "perfect") return judge.perfect;
  if (judgment === "good") return judge.good;
  if (judgment === "poor") return judge.poor;
  return judge.miss;
}

function draw2DRollingStep(
  ctx: CanvasRenderingContext2D,
  item: RollingVisibleStep,
  x: number,
  rows: readonly PieceId[],
  lanesTop: number,
  rowH: number,
  opts: {
    runoffAlpha: number;
    isTargetStep: boolean;
    pulsePhase: number;
    colors: PieceColors;
    enabled: ReadonlySet<PieceId> | null;
    noteStyle: NoteStyle;
    isKids: boolean;
    themeDef: ThemeDefinition;
    paletteDimToward: string;
    judgeColors: ThemeDefinition["judgement"];
    showSticking: boolean;
    useUniversalStickingNotation: boolean;
    leftHanded: boolean;
    resolveNoteHand?: RollingPractice2DDrawInput["resolveNoteHand"];
  },
) {
  const {
    runoffAlpha,
    isTargetStep,
    pulsePhase,
    colors,
    enabled,
    noteStyle,
    isKids,
    themeDef,
    paletteDimToward,
    judgeColors,
    showSticking,
    useUniversalStickingNotation,
    leftHanded,
    resolveNoteHand,
  } = opts;

  for (const note of item.step.notes) {
    const rowIdx = rows.indexOf(note.piece);
    if (rowIdx < 0) continue;
    const piece = PIECES[note.piece];
    if (!piece) continue;

    const cy = lanesTop + rowIdx * rowH + rowH * 0.5;
    const dimmed = !note.required || isDimmed(enabled, note.piece);

    const voiceJudge =
      item.pieceJudgments.get(note.piece)?.judgment ?? (item.judged ? item.judgment : null);
    const isPartialHit = !item.judged && item.partialPieces.has(note.piece);
    const effectiveJudge: Judgment | null = dimmed
      ? null
      : (voiceJudge ?? (isPartialHit ? "perfect" : null));
    const isMiss = effectiveJudge === "miss";
    const isHit = effectiveJudge != null && !isMiss;
    const isTargetNote = isTargetStep && !dimmed && !isHit && !isMiss;

    const rawColor = resolveVoiceColor(note.piece, colors, themeDef);
    const color = dimmed ? mixHex(rawColor, paletteDimToward, 0.25) : rawColor;

    const padH = Math.max(16, Math.min(rowH * 0.64, 34));
    const padW = Math.min(padH * 1.72, 54);
    const shape = Math.min(rowH * 0.64, 38);

    ctx.save();
    if (dimmed) ctx.globalAlpha = DISABLED_NOTE_ALPHA * runoffAlpha;
    else if (isMiss) ctx.globalAlpha = 0.82 * runoffAlpha;
    else ctx.globalAlpha = runoffAlpha;

    // Pulsing target frame when armed or waiting right on Hit Line
    if (isTargetNote) {
      ctx.save();
      const boost = 4 + pulsePhase * 4;
      ctx.strokeStyle = "#ffffff";
      ctx.shadowColor = themeDef.highway.hitLine;
      ctx.shadowBlur = 14;
      ctx.lineWidth = 2.6;
      roundRect(
        ctx,
        x - padW * 0.5 - boost * 0.5,
        cy - padH * 0.5 - boost * 0.5,
        padW + boost,
        padH + boost,
        12,
      );
      ctx.stroke();
      ctx.restore();
    }

    if (noteStyle === "shapes") {
      drawPieceShape(ctx, piece.kind, x, cy, shape, Math.min(rowH, 72), color);
    } else {
      drawGlowPad(ctx, x, cy, padW, padH, color, !dimmed && !isMiss);
      if (noteStyle === "instruments") {
        const mark = noteIconSize(padW, padH * 1.35, rowH * 0.78);
        drawDrumPieceIcon(
          ctx,
          note.piece === "hihat_pedal" ? "hihat_closed" : note.piece,
          color,
          x,
          cy,
          mark,
        );
      } else {
        drawStyledNote(ctx, piece, x, cy, Math.min(padH * 0.9, 22), "notation", "#fffaf3");
      }
      if (note.piece === "hihat_open" || note.piece === "hihat_pedal") {
        drawHatAccent(ctx, note.piece, x, cy, padW, padH);
      }
    }

    // Per-instance hit ring + check mark staying attached as the note glides left of Hit Line
    if (isHit && effectiveJudge) {
      const jColor = judgmentColorFor(effectiveJudge, judgeColors);
      ctx.save();
      ctx.globalAlpha = runoffAlpha;
      ctx.strokeStyle = jColor;
      ctx.lineWidth = 2.5;
      roundRect(ctx, x - padW * 0.5 - 2, cy - padH * 0.5 - 2, padW + 4, padH + 4, 11);
      ctx.stroke();

      // Compact check dot at top-right corner
      const bx = x + padW * 0.5;
      const by = cy - padH * 0.5;
      ctx.fillStyle = jColor;
      ctx.beginPath();
      ctx.arc(bx, by, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.font = "900 9px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("✓", bx, by + 0.5);
      ctx.restore();
    }

    ctx.restore();

    // Optional sticking hand badge at top-left corner of the 2D note
    if (showSticking) {
      const resolved = resolveNoteHand
        ? resolveNoteHand(item.step.absBeat, note.piece, note.hand, note.stickingOrigin)
        : { hand: note.hand, origin: note.stickingOrigin };
      if (resolved.hand) {
        const badgeSize = Math.max(15, Math.min(21, Math.round(padH * 0.72)));
        const anchorHalfW = noteStyle === "shapes" ? shape * 0.44 : padW * 0.46;
        const anchorHalfH = noteStyle === "shapes" ? shape * 0.42 : padH * 0.52;
        const badgeAlpha = dimmed
          ? DISABLED_NOTE_ALPHA * runoffAlpha
          : isMiss
            ? 0.84 * runoffAlpha
            : runoffAlpha;
        drawHandBadge(ctx, {
          piece: note.piece,
          hand: resolved.hand,
          isAuto: resolved.origin === "auto",
          x: x - anchorHalfW,
          y: cy - anchorHalfH,
          size: badgeSize,
          universal: useUniversalStickingNotation,
          leftHanded,
          locale: "pt-BR",
          isInfantil: isKids,
          alpha: badgeAlpha,
        });
      }
    }

    // Bold red X cross for missed notes gliding left past Hit Line
    if (isMiss) {
      drawMissedCross(ctx, x, cy, padW, padH, runoffAlpha);
    }
  }
}
