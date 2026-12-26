import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef } from "react";
import { formatDeltaMs, judgmentText } from "../../engine/hud";
import type { WaitModeEngine, WaitSnapshot } from "../../engine/waitMode";
import type { StickingOrigin } from "../../notation/sticking";
import { DEFAULT_COLORS, type PieceColors } from "../../pieces/colors";
import { PIECES } from "../../pieces/mapping";
import type { NoteStyle } from "../../prefs/uiPrefs";
import { drawRolling2DLanes } from "../../render/rollingPractice2D";
import { computeRollingTimelineMetrics } from "../../render/rollingTimeline";
import { computeRollingStaffMetrics, drawRollingPracticeStaff } from "../../render/staffDraw";
import { getThemeById, resolveCustomSheetPaper, type ExperienceMode, type ThemeId } from "../../theme/themes";
import type { Hand, PieceId } from "../../types/score";
import { DrumPieceIcon } from "../DrumPieceIcon";
import { hudFeedback } from "../hudFeedback";

export type WaitDualRollingHandle = {
  drawFrame: (nowMs: number, dtSec: number) => void;
  flashHit: (piece: PieceId) => void;
};

type Props = {
  wait: WaitModeEngine;
  snap: WaitSnapshot;
  rows: readonly PieceId[];
  flashPiece: PieceId | null;
  colors: PieceColors;
  colored: boolean;
  noteStyle: NoteStyle;
  experienceMode: ExperienceMode;
  theme: ThemeId;
  sheetBgColor?: string | null;
  showSticking: boolean;
  useUniversalStickingNotation: boolean;
  leftHanded: boolean;
  resolveNoteHand?: (
    absBeat: number,
    piece: PieceId,
    fallbackHand?: Hand,
    fallbackOrigin?: StickingOrigin,
  ) => { hand?: Hand; origin?: StickingOrigin };
  onPieceHit: (piece: PieceId) => void;
  onTogglePiece: (piece: PieceId) => void;
};

/**
 * Unified Dual-Layer 60 FPS Rolling Stage for Practice / Learn ("Treinar / Aprender"):
 * - Top band: 2D rolling drum lanes (left interactive piece gutter + right 60fps 2D Canvas)
 * - Bottom band: 5-line rolling percussion staff (left live status/judgment + right 60fps Staff Canvas)
 *
 * Both canvases share the EXACT same `RollingTimelineMetrics` (`hitX`, `pxPerSecond`) and
 * `RollingWindowResult` computed once per frame, guaranteeing pixel-perfect vertical alignment
 * across 1-bar, multi-bar, and multi-cycle continuous loops.
 */
export const WaitDualRollingStage = forwardRef<WaitDualRollingHandle, Props>(
  function WaitDualRollingStage(props, ref) {
    const {
      wait,
      snap,
      rows,
      flashPiece,
      colors,
      colored,
      noteStyle,
      experienceMode,
      theme,
      sheetBgColor,
      showSticking,
      useUniversalStickingNotation,
      leftHanded,
      resolveNoteHand,
      onPieceHit,
      onTogglePiece,
    } = props;

    const topWrapRef = useRef<HTMLDivElement>(null);
    const topCanvasRef = useRef<HTMLCanvasElement>(null);
    const staffWrapRef = useRef<HTMLDivElement>(null);
    const staffCanvasRef = useRef<HTMLCanvasElement>(null);

    const topSizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });
    const staffSizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });
    const enabledSetRef = useRef<Set<PieceId>>(new Set());
    const pieceFlashesRef = useRef<Partial<Record<PieceId, number>>>({});
    const staffHitFlashRef = useRef<{ amount: number; color: string | null }>({
      amount: 0,
      color: null,
    });

    const resolveThemedDef = () => {
      const base = getThemeById(theme);
      const custom = resolveCustomSheetPaper(sheetBgColor);
      if (!custom) return base;
      return {
        ...base,
        staff: {
          ...base.staff,
          paperBg: custom.bg,
          lineColor: custom.line,
          barLineColor: custom.line,
          noteheadColor: custom.ink,
        },
      };
    };

    const configRef = useRef({
      wait,
      rows,
      colors,
      colored,
      noteStyle,
      experienceMode,
      themeDef: resolveThemedDef(),
      showSticking,
      useUniversalStickingNotation,
      leftHanded,
      resolveNoteHand,
    });

    useLayoutEffect(() => {
      configRef.current = {
        wait,
        rows,
        colors,
        colored,
        noteStyle,
        experienceMode,
        themeDef: resolveThemedDef(),
        showSticking,
        useUniversalStickingNotation,
        leftHanded,
        resolveNoteHand,
      };
    });

    const drawBoth = (nowMs: number, dtSec: number) => {
      const cfg = configRef.current;

      // Decay per-piece and Hit Line flash smoothly without React re-renders
      const flashes = pieceFlashesRef.current;
      for (const key of cfg.rows) {
        const cur = flashes[key];
        if (cur != null && cur > 0) {
          flashes[key] = Math.max(0, cur - dtSec * 4.8);
        }
      }
      if (staffHitFlashRef.current.amount > 0) {
        staffHitFlashRef.current.amount = Math.max(
          0,
          staffHitFlashRef.current.amount - dtSec * 4.5,
        );
      }

      const topSize = topSizeRef.current;
      const staffSize = staffSizeRef.current;
      const sharedW = Math.max(topSize.w, staffSize.w);
      if (sharedW < 2) return;

      // Single source of truth for BOTH canvases: identical hitX, pxPerSecond, lookahead, and rolling window!
      const timeline = computeRollingTimelineMetrics(sharedW, cfg.wait.bpm);
      const win = cfg.wait.getRollingWindow(timeline.lookaheadSec, timeline.pastSec);

      const enabledSet = enabledSetRef.current;
      enabledSet.clear();
      for (const piece of cfg.wait.piecesInPassage) {
        if (cfg.wait.isPieceEnabled(piece)) enabledSet.add(piece);
      }

      const pendingPieces =
        cfg.wait.status === "armed"
          ? cfg.wait.armedPieces
          : cfg.wait.status === "waiting"
            ? cfg.wait.snapshot().pendingPieces
            : EMPTY_PIECES;

      // 1. Top layer: 2D Rolling Drum Lanes
      const topCanvas = topCanvasRef.current;
      if (topCanvas && topSize.w >= 2 && topSize.h >= 2) {
        const ctx2D = topCanvas.getContext("2d");
        if (ctx2D) {
          drawRolling2DLanes({
            ctx: ctx2D,
            w: topSize.w,
            h: topSize.h,
            nowMs,
            rows: cfg.rows,
            window: win,
            timeline,
            status: cfg.wait.status,
            waitingInstanceId: cfg.wait.waitingInstanceId,
            armedInstanceId: cfg.wait.armedInstanceId,
            pendingPieces,
            pieceFlashes: flashes,
            colors: cfg.colors,
            enabled: enabledSet,
            noteStyle: cfg.noteStyle,
            experienceMode: cfg.experienceMode,
            themeDef: cfg.themeDef,
            showSticking: cfg.showSticking,
            useUniversalStickingNotation: cfg.useUniversalStickingNotation,
            leftHanded: cfg.leftHanded,
            resolveNoteHand: cfg.resolveNoteHand,
          });
        }
      }

      // 2. Bottom layer: 5-Line Rolling Percussion Staff (pixel-locked to top 2D layer!)
      const staffCanvas = staffCanvasRef.current;
      if (staffCanvas && staffSize.w >= 2 && staffSize.h >= 2) {
        const ctxStaff = staffCanvas.getContext("2d");
        if (ctxStaff) {
          const staffMetrics = {
            ...computeRollingStaffMetrics(staffSize.w, staffSize.h, cfg.wait.bpm),
            hitX: timeline.hitX,
            pxPerSecond: timeline.pxPerSecond,
            pxPerBeat: timeline.pxPerBeat,
            visibleBeats: timeline.visibleBeats,
            lookaheadSec: timeline.lookaheadSec,
            pastSec: timeline.pastSec,
          };
          drawRollingPracticeStaff({
            ctx: ctxStaff,
            w: staffSize.w,
            h: staffSize.h,
            nowMs,
            window: win,
            status: cfg.wait.status,
            waitingInstanceId: cfg.wait.waitingInstanceId,
            armedInstanceId: cfg.wait.armedInstanceId,
            hitFlash: staffHitFlashRef.current.amount,
            hitFlashColor: staffHitFlashRef.current.color,
            colored: cfg.colored,
            colors: cfg.colors,
            enabled: enabledSet,
            noteStyle: cfg.noteStyle,
            experienceMode: cfg.experienceMode,
            themeDef: cfg.themeDef,
            showSticking: cfg.showSticking,
            useUniversalStickingNotation: cfg.useUniversalStickingNotation,
            leftHanded: cfg.leftHanded,
            resolveNoteHand: cfg.resolveNoteHand,
            metrics: staffMetrics,
          });
        }
      }
    };

    useImperativeHandle(
      ref,
      () => ({
        drawFrame: (nowMs: number, dtSec: number) => {
          drawBoth(nowMs, dtSec);
        },
        flashHit: (piece: PieceId) => {
          const cfg = configRef.current;
          pieceFlashesRef.current[piece] = 1;
          staffHitFlashRef.current = {
            amount: 1,
            color:
              cfg.colors[piece] ?? PIECES[piece]?.color ?? cfg.themeDef.staff.playheadColor,
          };
        },
      }),
      [],
    );

    useEffect(() => {
      const topWrap = topWrapRef.current;
      const topCanvas = topCanvasRef.current;
      const staffWrap = staffWrapRef.current;
      const staffCanvas = staffCanvasRef.current;
      if (!topWrap || !topCanvas || !staffWrap || !staffCanvas) return;

      const syncCanvas = (
        wrap: HTMLDivElement,
        canvas: HTMLCanvasElement,
        target: { w: number; h: number },
      ) => {
        const w = wrap.clientWidth;
        const h = wrap.clientHeight;
        if (w < 2 || h < 2) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const bw = Math.max(1, Math.floor(w * dpr));
        const bh = Math.max(1, Math.floor(h * dpr));
        if (canvas.width !== bw || canvas.height !== bh) {
          canvas.width = bw;
          canvas.height = bh;
        }
        const ctx = canvas.getContext("2d");
        ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
        target.w = w;
        target.h = h;
      };

      const measureAll = () => {
        syncCanvas(topWrap, topCanvas, topSizeRef.current);
        syncCanvas(staffWrap, staffCanvas, staffSizeRef.current);
        drawBoth(performance.now(), 0);
      };

      measureAll();
      const ro = new ResizeObserver(measureAll);
      ro.observe(topWrap);
      ro.observe(staffWrap);
      return () => ro.disconnect();
    }, []);

    useEffect(() => {
      drawBoth(performance.now(), 0);
    }, [
      snap.revision,
      rows,
      colors,
      colored,
      noteStyle,
      experienceMode,
      theme,
      sheetBgColor,
      showSticking,
      useUniversalStickingNotation,
      leftHanded,
    ]);

    const isKids = experienceMode === "kids";
    const statusLabel =
      snap.status === "briefing"
        ? "Regras"
        : snap.status === "finished"
          ? "Concluído"
          : snap.status === "armed"
            ? "1º toque"
            : snap.status === "counting_in"
              ? "Contagem"
              : snap.status === "waiting"
                ? "Aguardando"
                : snap.status === "playing"
                  ? "Tocando"
                  : "Pronto";

    const [jWord, jClass] = judgmentText(snap.lastJudgment);
    const feedback = hudFeedback({
      judgment: jWord,
      judgmentClass: jClass,
      pro: !isKids,
      experienceMode,
      theme,
      msText: formatDeltaMs(snap.lastDeltaMs),
    });

    const armedPieces = snap.status === "armed" ? snap.armedPieces : [];
    const showWrongArmedHint = snap.status === "armed" && snap.armedWrongPiece != null;

    return (
      <div className="wm-dual-shell">
        {/* TOP LAYER: 2D Rolling Drum Lanes (Left Piece Gutter + Right 60fps 2D Canvas) */}
        <section className="wm-dual-top" aria-label="Pista 2D rolante">
          <div className="wm-dual-pieces">
            <div className="wm-dual-pieces-ruler">
              <span>Peças</span>
            </div>
            <div className="wm-dual-pieces-list">
              {rows.map((piece) => {
                const color = colors[piece] ?? DEFAULT_COLORS[piece];
                const enabled = wait.isPieceEnabled(piece);
                const flashing = flashPiece === piece;
                const awaiting =
                  (snap.status === "waiting" || snap.status === "armed") &&
                  snap.pendingPieces.includes(piece);
                return (
                  <div
                    key={piece}
                    className={`wm-dual-piece-row${enabled ? "" : " is-muted"}${flashing ? " is-hit" : ""}${awaiting ? " is-awaiting" : ""}`}
                    style={{ "--piece-color": color } as React.CSSProperties}
                  >
                    <div className="wm-piece-cell">
                      <button
                        type="button"
                        className="wm-piece-trigger"
                        onClick={() => onPieceHit(piece)}
                        title={`Tocar ${PIECES[piece].label}`}
                      >
                        <span className="wm-piece-icon">
                          <DrumPieceIcon piece={piece} color={color} size={26} decorative />
                        </span>
                        <span className="wm-piece-name">{PIECES[piece].label}</span>
                      </button>
                      <button
                        type="button"
                        className={`wm-eye-btn${enabled ? " is-on" : ""}`}
                        aria-label={
                          enabled
                            ? `Desabilitar ${PIECES[piece].label}`
                            : `Habilitar ${PIECES[piece].label}`
                        }
                        title={enabled ? "Desabilitar peça" : "Habilitar peça"}
                        aria-pressed={enabled}
                        onClick={() => onTogglePiece(piece)}
                      >
                        <EyeToggleIcon open={enabled} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="wm-dual-track-wrap" ref={topWrapRef}>
            <canvas className="wm-rolling-canvas" ref={topCanvasRef} />

            {/* Listen & Repeat prominent turn banner */}
            {snap.callPhase !== "off" && (snap.status === "playing" || snap.status === "waiting") ? (
              <div
                key={`${snap.callPhase}-${snap.callPauseBeatsLeft}`}
                className={`wm-call-turn-banner is-${snap.callPhase}`}
                role="status"
                aria-live="polite"
                data-call-banner={snap.callPhase}
              >
                {snap.callPhase === "listen"
                  ? "🎧 Minha vez! Ouça e aprenda..."
                  : snap.callPhase === "pause"
                    ? snap.callNextTurn === "play"
                      ? `⏱ Prepare-se! Sua vez em ${snap.callPauseBeatsLeft}...`
                      : `⏱ Respire! Próxima demonstração em ${snap.callPauseBeatsLeft}...`
                    : "🥁 Sua vez! Toque agora!"}
              </div>
            ) : null}

            {/* Count-in visual badge */}
            {snap.status === "counting_in" && snap.countInLabel ? (
              <div className="wm-countin-overlay" role="status" aria-live="assertive">
                <span className="wm-countin-kicker">Contagem</span>
                <strong key={snap.countInLabel} className="wm-countin-number">
                  {snap.countInLabel}
                </strong>
              </div>
            ) : null}

            {/* Armed (first-hit) prompt banner */}
            {snap.status === "armed" && armedPieces.length > 0 ? (
              <div
                key={snap.armedHintSeq}
                className={`wm-armed-banner${showWrongArmedHint ? " is-hint" : ""}`}
                role="status"
                aria-live="polite"
              >
                <span className="wm-armed-text">
                  {showWrongArmedHint ? "Comece tocando:" : "Toque a 1ª nota para começar:"}
                </span>
                <div className="wm-armed-pieces">
                  {armedPieces.map((piece) => {
                    const col = colors[piece] ?? DEFAULT_COLORS[piece];
                    return (
                      <span
                        key={piece}
                        className="wm-armed-chip"
                        style={{ "--piece-color": col } as React.CSSProperties}
                      >
                        <DrumPieceIcon piece={piece} color={col} size={20} decorative />
                        <span>{PIECES[piece].label}</span>
                      </span>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>
        </section>

        {/* BOTTOM LAYER: 5-Line Rolling Percussion Staff (pixel-aligned 1:1 with 2D track above) */}
        <section className="wm-dual-staff" aria-label="Partitura rolante de 5 linhas">
          <div className="wm-staff-gutter">
            <span className={`wm-status-pill is-${snap.status}`}>{statusLabel}</span>
            {snap.lastOutOfWindowHint ? (
              <div
                key={`hint-${snap.lastOutOfWindowHint.seq}`}
                className={`wm-judge-chip is-hint is-${snap.lastOutOfWindowHint.kind}`}
                data-out-of-window-hint={snap.lastOutOfWindowHint.kind}
                role="status"
                aria-live="polite"
              >
                <span className="wm-judge-word">{snap.lastOutOfWindowHint.label}</span>
                {snap.lastOutOfWindowHint.deltaMs != null ? (
                  <span className="wm-judge-ms">
                    {formatDeltaMs(snap.lastOutOfWindowHint.deltaMs)}
                  </span>
                ) : null}
              </div>
            ) : feedback.word ? (
              <div
                key={snap.judgmentSeq}
                className={`wm-judge-chip is-${feedback.tone}`}
                aria-live="polite"
              >
                <span className="wm-judge-word">{feedback.word}</span>
                {feedback.offset ? <span className="wm-judge-ms">{feedback.offset}</span> : null}
              </div>
            ) : (
              <span className="wm-waiting-sub">Partitura 5 linhas</span>
            )}
            {snap.status === "waiting" && snap.pendingPieces.length > 0 ? (
              <div className="wm-pending-chips">
                {snap.pendingPieces.map((id) => (
                  <span
                    key={id}
                    className="wm-pending-chip"
                    style={{ "--piece-color": colors[id] ?? DEFAULT_COLORS[id] } as React.CSSProperties}
                  >
                    <span className="wm-pending-dot" aria-hidden="true" />
                    {PIECES[id].label}
                  </span>
                ))}
              </div>
            ) : null}
          </div>

          <div className="wm-dual-staff-track" ref={staffWrapRef}>
            <canvas className="wm-rolling-canvas" ref={staffCanvasRef} />
          </div>
        </section>
      </div>
    );
  },
);

const EMPTY_PIECES: readonly PieceId[] = [];

function EyeToggleIcon({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path
        d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {open ? (
        <circle cx="12" cy="12" r="3" fill="currentColor" />
      ) : (
        <path d="M4 4l16 16" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      )}
    </svg>
  );
}
