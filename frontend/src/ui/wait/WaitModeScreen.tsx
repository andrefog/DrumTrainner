import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { GameEngine } from "../../engine/GameEngine";
import {
  WaitModeEngine,
  type WaitChordMode,
  type WaitDifficulty,
  type WaitPassReport,
  type WaitSnapshot,
} from "../../engine/waitMode";
import { formatBarRangeLabel, type WaitPassage } from "../../engine/waitPassage";
import { shouldPlayHitSound, type InputSource } from "../../input/hitAudio";
import { hitWindowPresetForTheme } from "../../judge/hitWindows";
import { inferAutoSticking, isFootPiece, type StickingOrigin } from "../../notation/sticking";
import {
  WAIT_GUTTER_PX,
  beatToTrackPercent,
  buildPageGridLines,
} from "../../notation/waitLayout";
import { DEFAULT_COLORS, type PieceColors } from "../../pieces/colors";
import { PIECES } from "../../pieces/mapping";
import type { NoteStyle } from "../../prefs/uiPrefs";
import { getThemeById, type ExperienceMode, type ThemeId } from "../../theme/themes";
import type { Hand, PieceId } from "../../types/score";
import { DrumPieceIcon } from "../DrumPieceIcon";
import { PlatinumStar } from "../PlatinumStar";
import { WaitModeHeader, type WaitWarmupControls } from "./WaitModeHeader";
import { WaitNoteGlyph, type WaitNoteVisualState } from "./WaitNoteGlyph";
import { WaitStaffFooter } from "./WaitStaffFooter";

const METRONOME_LOOKAHEAD_SEC = 0.1;

type Props = {
  passage: WaitPassage;
  engine: GameEngine;
  colors: PieceColors;
  colored: boolean;
  initialEnabledPieces: readonly PieceId[];
  initialMetronome: boolean;
  noteStyle: NoteStyle;
  experienceMode?: ExperienceMode;
  theme: ThemeId;
  backLabel?: string;
  warmup?: WaitWarmupControls;
  useUniversalStickingNotation?: boolean;
  leftHanded?: boolean;
  /** Controlled hands visibility (for GameScreen). When omitted, WaitModeScreen manages local toggle (default on for explicit sticking). */
  handsActive?: boolean;
  handsAuto?: boolean;
  onToggleHands?: () => void;
  /** Fired once per completed full pass through the passage (used by Learn & Drills to record progress). */
  onPassComplete?: (report: WaitPassReport) => void;
  onNoteStyle: (next: NoteStyle) => void;
  onBack: () => void;
};

/**
 * Fixed 2D Wait Mode ("Treinar") screen.
 * Reuses existing InputHub (MIDI + keyboard + Alesis Nitro Pro + crosstalk), Synth (with open hi-hat choke),
 * NoteStyle drawings, PieceColors, and active theme without playing the backing MP3/stems.
 */
export function WaitModeScreen({
  passage,
  engine,
  colors,
  colored,
  initialEnabledPieces,
  initialMetronome,
  noteStyle,
  experienceMode = "adult",
  theme,
  backLabel,
  warmup,
  useUniversalStickingNotation = true,
  leftHanded = false,
  handsActive,
  handsAuto = false,
  onToggleHands,
  onPassComplete,
  onNoteStyle,
  onBack,
}: Props) {
  const [wait] = useState(
    () =>
      new WaitModeEngine(passage, {
        enabledPieces: new Set(initialEnabledPieces),
        metronome: initialMetronome,
        hitWindowPreset: hitWindowPresetForTheme(theme),
      }),
  );

  useEffect(() => {
    wait.setHitWindowPreset(hitWindowPresetForTheme(theme));
  }, [theme, wait]);

  const [snap, setSnap] = useState<WaitSnapshot>(() => wait.snapshot());
  const [dismissedPass, setDismissedPass] = useState(0);
  const [localHandsActive, setLocalHandsActive] = useState(true);
  const [flashPiece, setFlashPiece] = useState<PieceId | null>(null);
  const lastReportedPassRef = useRef(0);
  const onPassCompleteRef = useRef(onPassComplete);
  useEffect(() => {
    onPassCompleteRef.current = onPassComplete;
  }, [onPassComplete]);
  useEffect(() => {
    const report = snap.lastPassReport;
    if (!report || report.passNumber <= lastReportedPassRef.current) return;
    lastReportedPassRef.current = report.passNumber;
    onPassCompleteRef.current?.(report);
  }, [snap.completedPasses, snap.lastPassReport]);
  const effectiveHandsActive = handsActive ?? localHandsActive;
  const handleToggleHands = onToggleHands ?? (() => setLocalHandsActive((prev) => !prev));
  const flashTimerRef = useRef<number>(0);
  const gridHeadRef = useRef<HTMLDivElement>(null);
  const staffHeadRef = useRef<HTMLDivElement>(null);

  const syncPlayheads = useCallback(() => {
    const pct = beatToTrackPercent(wait.playheadBeat, wait.currentPage.totalBeats);
    if (gridHeadRef.current) gridHeadRef.current.style.left = pct;
    if (staffHeadRef.current) staffHeadRef.current.style.left = pct;
  }, [wait]);

  const publishSnap = useCallback(() => {
    syncPlayheads();
    setSnap(wait.snapshot());
  }, [syncPlayheads, wait]);

  const nowSec = useCallback(() => engine.clock.ensure().currentTime, [engine]);

  const triggerFlash = useCallback((pieceId: PieceId) => {
    setFlashPiece(pieceId);
    window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => setFlashPiece(null), 130);
  }, []);

  const handlePieceInput = useCallback(
    (pieceId: PieceId, velocity: number, source: InputSource = "pointer") => {
      const t = nowSec();
      const muteInternalPads =
        typeof engine.synth.getMix === "function" ? engine.synth.getMix().muteInternalPads : false;
      if (shouldPlayHitSound(source, engine.clock.hitSound, muteInternalPads)) {
        if (typeof engine.synth.padHit === "function") {
          engine.synth.padHit(pieceId, t, velocity);
        } else {
          engine.synth.hit(pieceId, t, velocity);
        }
      }
      triggerFlash(pieceId);
      const res = wait.registerHit(pieceId, velocity, t);
      if (res.matchedStepId != null || res.judgment != null) {
        publishSnap();
      }
    },
    [engine.clock, engine.synth, nowSec, publishSnap, triggerFlash, wait],
  );

  // Intercept existing InputHub (Web MIDI + keyboard + gamepad + Alesis mapping + debounce + crosstalk)
  useEffect(() => {
    engine.input.setHitInterceptor(handlePieceInput);
    return () => {
      engine.input.setHitInterceptor(null);
      window.clearTimeout(flashTimerRef.current);
    };
  }, [engine.input, handlePieceInput]);

  // Escape key returns cleanly to the sheet; Space toggles play/pause unless focused on a button
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === "Escape") {
        event.preventDefault();
        onBack();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onBack]);

  // AudioContext.currentTime + requestAnimationFrame clock loop (zero Date.now / setInterval)
  useEffect(() => {
    syncPlayheads();
    let frame = 0;
    const tick = () => {
      frame = requestAnimationFrame(tick);
      if (wait.status === "ready") return;
      const ctx = engine.clock.ctx;
      if (!ctx || ctx.state !== "running") return;
      const t = ctx.currentTime;
      const changed = wait.advance(t);
      syncPlayheads();
      const clicks = wait.collectMetronomeClicks(t, METRONOME_LOOKAHEAD_SEC);
      for (const click of clicks) {
        engine.synth.click(click.whenSec, click.accent);
      }
      if (changed) setSnap(wait.snapshot());
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [engine.clock, engine.synth, syncPlayheads, wait]);

  const handleTogglePlay = useCallback(async () => {
    if (wait.status === "playing" || wait.status === "waiting") {
      wait.pause();
      publishSnap();
      return;
    }
    const ctx = engine.clock.ensure();
    if (ctx.state === "suspended") {
      try {
        await ctx.resume();
      } catch {
        return;
      }
    }
    wait.play(ctx.currentTime);
    publishSnap();
  }, [engine.clock, publishSnap, wait]);

  const handleRestart = useCallback(() => {
    const wasRunning = wait.status === "playing" || wait.status === "waiting";
    const t = engine.clock.ctx?.currentTime;
    wait.restart(t, wasRunning);
    publishSnap();
  }, [engine.clock, publishSnap, wait]);

  const handleBpmDelta = useCallback(
    (delta: number) => {
      wait.setBpm(wait.bpm + delta, engine.clock.ctx?.currentTime);
      publishSnap();
    },
    [engine.clock, publishSnap, wait],
  );

  const handleBpmReset = useCallback(() => {
    wait.setBpm(passage.bpm, engine.clock.ctx?.currentTime);
    publishSnap();
  }, [engine.clock, passage.bpm, publishSnap, wait]);

  const handleToggleMetronome = useCallback(() => {
    wait.setMetronome(!wait.metronome);
    publishSnap();
  }, [publishSnap, wait]);

  const handleDifficulty = useCallback(
    (next: WaitDifficulty) => {
      wait.setDifficulty(next, engine.clock.ctx?.currentTime);
      publishSnap();
    },
    [engine.clock, publishSnap, wait],
  );

  const handleChordMode = useCallback(
    (next: WaitChordMode) => {
      wait.setChordMode(next, engine.clock.ctx?.currentTime);
      publishSnap();
    },
    [engine.clock, publishSnap, wait],
  );

  const handlePage = useCallback(
    (index: number) => {
      wait.goToPage(index, engine.clock.ctx?.currentTime);
      publishSnap();
    },
    [engine.clock, publishSnap, wait],
  );

  const handleTogglePiece = useCallback(
    (piece: PieceId) => {
      const next = !wait.isPieceEnabled(piece);
      wait.setPieceEnabled(piece, next, engine.clock.ctx?.currentTime);
      if (next) engine.synth.hit(piece, null, 95);
      else engine.synth.muteClick();
      publishSnap();
    },
    [engine.clock, engine.synth, publishSnap, wait],
  );

  const page = wait.currentPage;
  const firstBarNumber = passage.sourceStartBar + page.startBar + 1;
  const gridLines = useMemo(
    () => buildPageGridLines(page.barCount, passage.beatsPerBar, firstBarNumber),
    [page.barCount, passage.beatsPerBar, firstBarNumber],
  );
  const barRangeLabel = useMemo(() => formatBarRangeLabel(passage), [passage]);
  const satisfiedForStep = useCallback((stepId: number) => wait.satisfiedForStep(stepId), [wait]);

  // Display highest-pitched pieces at the top and kick at the bottom (natural drum reading order)
  const rows = useMemo(() => [...wait.piecesInPassage].reverse(), [wait.piecesInPassage]);

  // Live auto-sticking lookup when user toggles the Hands icon on an imported song without resetting playback
  const autoHandsByKey = useMemo(() => {
    if (!handsAuto || !effectiveHandsActive) return null;
    const inferred = inferAutoSticking(
      passage.notes.map((n) => ({
        bar: n.bar,
        t: n.beatInBar,
        piece: n.piece,
        vel: n.vel,
        hand: n.hand,
        graceHand: n.graceHand,
      })),
      { bpm: passage.bpm, beatsPerBar: passage.beatsPerBar },
    );
    const map = new Map<string, { hand: Hand; origin: StickingOrigin }>();
    for (const n of inferred) {
      if (!n.hand || isFootPiece(n.piece)) continue;
      const absBeat = n.bar * passage.beatsPerBar + n.t;
      const key = `${Math.round(absBeat * 24)}:${n.piece}`;
      map.set(key, { hand: n.hand, origin: n.stickingOrigin ?? "auto" });
    }
    return map;
  }, [handsAuto, effectiveHandsActive, passage]);

  const resolveStepNoteHand = useCallback(
    (
      absBeat: number,
      piece: PieceId,
      fallbackHand?: Hand,
      fallbackOrigin?: StickingOrigin,
    ): { hand?: Hand; origin?: StickingOrigin } => {
      if (!effectiveHandsActive || isFootPiece(piece)) return {};
      if (fallbackHand != null && fallbackOrigin !== "auto") {
        return { hand: fallbackHand, origin: "explicit" as StickingOrigin };
      }
      if (autoHandsByKey) {
        const key = `${Math.round(absBeat * 24)}:${piece}`;
        const hit = autoHandsByKey.get(key);
        if (hit) return hit;
      }
      if (!handsAuto && fallbackHand != null) {
        return { hand: fallbackHand, origin: fallbackOrigin ?? ("explicit" as StickingOrigin) };
      }
      return {};
    },
    [autoHandsByKey, effectiveHandsActive, handsAuto],
  );

  const stepBeatById = useMemo(() => {
    const map = new Map<number, number>();
    for (const s of page.steps) map.set(s.id, s.absBeat);
    return map;
  }, [page.steps]);

  const resolveFooterHand = useCallback(
    (stepId: number, piece: PieceId, fallbackHand?: Hand, fallbackOrigin?: StickingOrigin) => {
      const absBeat = stepBeatById.get(stepId) ?? 0;
      return resolveStepNoteHand(absBeat, piece, fallbackHand, fallbackOrigin);
    },
    [resolveStepNoteHand, stepBeatById],
  );

  const themeDef = getThemeById(theme);

  return (
    <div
      className="wm-screen"
      data-theme={themeDef.id}
      data-theme-category={themeDef.category}
      data-color-scheme={themeDef.colorScheme}
      data-experience-mode={experienceMode}
      data-status={snap.status}
      data-screen="wait-mode"
      style={{ "--wait-gutter": `${WAIT_GUTTER_PX}px` } as React.CSSProperties}
    >
      <WaitModeHeader
        title={passage.title}
        barRangeLabel={barRangeLabel}
        backLabel={backLabel}
        warmup={warmup}
        handsActive={effectiveHandsActive}
        handsAuto={handsAuto}
        onToggleHands={handleToggleHands}
        status={snap.status}
        bpm={snap.bpm}
        metronome={snap.metronome}
        difficulty={snap.difficulty}
        chordMode={snap.chordMode}
        noteStyle={noteStyle}
        experienceMode={experienceMode}
        theme={theme}
        pageIndex={snap.pageIndex}
        pageCount={snap.pageCount}
        onBack={onBack}
        onTogglePlay={() => void handleTogglePlay()}
        onRestart={handleRestart}
        onBpmDelta={handleBpmDelta}
        onBpmReset={handleBpmReset}
        onToggleMetronome={handleToggleMetronome}
        onDifficulty={handleDifficulty}
        onChordMode={handleChordMode}
        onNoteStyle={onNoteStyle}
        onPage={handlePage}
      />

      <main className="wm-main" aria-label="Grade fixa de treino">
        <div className="wm-board">
          {/* Bar numbers header aligned 1:1 with grid columns */}
          <div className="wm-ruler-row">
            <div className="wm-ruler-gutter">
              <span>Peças</span>
            </div>
            <div className="wm-ruler-track">
              {gridLines
                .filter((line) => line.kind === "bar" && line.barNumber != null)
                .map((line) => (
                  <span
                    key={`bar-num-${line.beat}`}
                    className="wm-bar-badge"
                    style={{ left: `${(line.ratio * 100).toFixed(4)}%` }}
                  >
                    Comp. {line.barNumber}
                  </span>
                ))}
            </div>
          </div>

          <div className="wm-grid-shell">
            {/* Shared vertical background guides + waiting column highlight + playhead */}
            <div className="wm-track-overlay" aria-hidden="true">
              {gridLines.map((line) => (
                <div
                  key={`${line.kind}-${line.beat}`}
                  className={`wm-grid-line is-${line.kind}`}
                  style={{ left: `${(line.ratio * 100).toFixed(4)}%` }}
                />
              ))}
              {snap.waitingStepId != null
                ? page.steps
                    .filter((s) => s.id === snap.waitingStepId)
                    .map((step) => (
                      <div
                        key={`wait-hl-${step.id}`}
                        className="wm-wait-column"
                        style={{ left: beatToTrackPercent(step.pageBeat, page.totalBeats) }}
                      />
                    ))
                : null}
              <div className="wm-playhead" ref={gridHeadRef} />
            </div>

            {/* Piece rows: left clickable piece + eye toggle, right fixed horizontal note lane */}
            <div className="wm-rows">
              {rows.map((piece) => {
                const color = colors[piece] ?? DEFAULT_COLORS[piece];
                const enabled = wait.isPieceEnabled(piece);
                const flashing = flashPiece === piece;
                const awaiting = snap.status === "waiting" && snap.pendingPieces.includes(piece);

                return (
                  <div
                    key={piece}
                    className={`wm-row${enabled ? "" : " is-muted"}${flashing ? " is-hit" : ""}${awaiting ? " is-awaiting" : ""}`}
                    style={{ "--piece-color": color } as React.CSSProperties}
                  >
                    <div className="wm-piece-cell">
                      <button
                        type="button"
                        className="wm-piece-trigger"
                        onClick={() => handlePieceInput(piece, 110)}
                        title={`Tocar ${PIECES[piece].label}`}
                      >
                        <span className="wm-piece-icon">
                          <DrumPieceIcon piece={piece} color={color} size={28} decorative />
                        </span>
                        <span className="wm-piece-name">{PIECES[piece].label}</span>
                      </button>
                      <button
                        type="button"
                        className={`wm-eye-btn${enabled ? " is-on" : ""}`}
                        aria-label={enabled ? `Desabilitar ${PIECES[piece].label}` : `Habilitar ${PIECES[piece].label}`}
                        title={enabled ? "Desabilitar peça" : "Habilitar peça"}
                        aria-pressed={enabled}
                        onClick={() => handleTogglePiece(piece)}
                      >
                        <EyeToggleIcon open={enabled} />
                      </button>
                    </div>

                    <div className="wm-lane-cell">
                      {page.steps.map((step) => {
                        const note = step.notes.find((n) => n.piece === piece);
                        if (!note) return null;
                        const completed = snap.completedStepIds.has(step.id);
                        const missed = snap.missedStepIds.has(step.id);
                        const partial = wait.satisfiedForStep(step.id);
                        let state: WaitNoteVisualState = "pending";
                        if (!note.required) state = "dimmed";
                        else if (missed) state = "miss";
                        else if (completed || partial.has(piece)) state = "hit";
                        else if (snap.waitingStepId === step.id) state = "waiting";

                        const resolvedHand = resolveStepNoteHand(
                          step.absBeat,
                          piece,
                          note.hand,
                          note.stickingOrigin,
                        );
                        return (
                          <div
                            key={`${step.id}-${piece}`}
                            className="wm-note-slot"
                            style={{ left: beatToTrackPercent(step.pageBeat, page.totalBeats) }}
                          >
                            <WaitNoteGlyph
                              piece={piece}
                              color={color}
                              style={noteStyle}
                              state={state}
                              hand={resolvedHand.hand}
                              stickingOrigin={resolvedHand.origin}
                              useUniversalStickingNotation={useUniversalStickingNotation}
                              leftHanded={leftHanded}
                              experienceMode={experienceMode}
                              theme={theme}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </main>

      {snap.lastPassReport && snap.lastPassReport.passNumber > dismissedPass ? (
        <div
          className={`wm-pass-banner${snap.lastPassReport.platinum ? " is-platinum" : ""}`}
          role="status"
          aria-live="polite"
        >
          <div className="wm-pass-stars">
            {snap.lastPassReport.platinum ? (
              <PlatinumStar size={32} showText />
            ) : (
              <span
                className="wm-pass-star-row"
                aria-label={`${snap.lastPassReport.stars} de 3 estrelas`}
              >
                {[1, 2, 3].map((n) => (
                  <span key={n} className={n <= snap.lastPassReport!.stars ? "is-lit" : ""}>
                    ★
                  </span>
                ))}
              </span>
            )}
          </div>
          <div className="wm-pass-metrics">
            <strong>{snap.lastPassReport.accuracy}%</strong>
            <span>
              {snap.lastPassReport.perfect} Perfeito · {snap.lastPassReport.good} Bom ·{" "}
              {snap.lastPassReport.poor} Ruim · {snap.lastPassReport.miss} Errou
            </span>
          </div>
          <button
            type="button"
            className="wm-pass-dismiss"
            aria-label="Fechar resultado"
            onClick={() => setDismissedPass(snap.lastPassReport?.passNumber ?? 0)}
          >
            ✕
          </button>
        </div>
      ) : null}

      <WaitStaffFooter
        page={page}
        gridLines={gridLines}
        colors={colors}
        colored={colored}
        experienceMode={experienceMode}
        theme={theme}
        useUniversalStickingNotation={useUniversalStickingNotation}
        leftHanded={leftHanded}
        resolveNoteHand={resolveFooterHand}
        status={snap.status}
        waitingStepId={snap.waitingStepId}
        pendingPieces={snap.pendingPieces}
        completedStepIds={snap.completedStepIds}
        missedStepIds={snap.missedStepIds}
        lastJudgment={snap.lastJudgment}
        lastDeltaMs={snap.lastDeltaMs}
        judgmentSeq={snap.judgmentSeq}
        satisfiedForStep={satisfiedForStep}
        playheadRef={staffHeadRef}
      />
    </div>
  );
}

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
