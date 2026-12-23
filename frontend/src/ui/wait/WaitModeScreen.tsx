import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useWakeLock } from "../../hooks/useWakeLock";
import type { GameEngine } from "../../engine/GameEngine";
import {
  WaitModeEngine,
  type PracticeStartMode,
  type WaitChallengeProgress,
  type WaitChordMode,
  type WaitDifficulty,
  type WaitPassReport,
  type WaitSnapshot,
} from "../../engine/waitMode";
import { formatBarRangeLabel, type WaitPassage } from "../../engine/waitPassage";
import { shouldPlayHitSound, type InputSource } from "../../input/hitAudio";
import { hitWindowPresetForExperienceMode } from "../../judge/hitWindows";
import { inferAutoSticking, isFootPiece, type StickingOrigin } from "../../notation/sticking";
import { WAIT_GUTTER_PX } from "../../notation/waitLayout";
import type { PieceColors } from "../../pieces/colors";
import {
  browserPrefs,
  readPracticeStartMode,
  writePracticeStartMode,
  type NoteStyle,
} from "../../prefs/uiPrefs";
import { ThemeBackdrop } from "../../theme/ThemeBackdrop";
import { getThemeById, type ExperienceMode, type ThemeId } from "../../theme/themes";
import type { Hand, PieceId } from "../../types/score";
import { resolveMascotForSession, type MascotChoice } from "../mascot/mood";
import { useMascotMood } from "../mascot/useMascotMood";
import { WaitDualRollingStage, type WaitDualRollingHandle } from "./WaitDualRollingStage";
import { WaitModeHeader, type WaitWarmupControls } from "./WaitModeHeader";
import {
  WaitBriefingCard,
  WaitMiniGameHud,
  WaitResultCard,
  type WaitResultConsistencyFeedback,
} from "./WaitMiniGameOverlays";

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
  /** Fixed loop goal for Learn lessons (e.g. 4 laps); null/omitted = infinite free loop. */
  targetCycles?: number | null;
  mascotChoice?: MascotChoice;
  useUniversalStickingNotation?: boolean;
  leftHanded?: boolean;
  /** Controlled hands visibility (for GameScreen). When omitted, WaitModeScreen manages local toggle. */
  handsActive?: boolean;
  handsAuto?: boolean;
  onToggleHands?: () => void;
  /** Fired once per completed loop pass (used by Drills to record progress). */
  onPassComplete?: (report: WaitPassReport) => void;
  /** Fired when a fixed-goal Learn mini-game finishes all target cycles. */
  onChallengeComplete?: (result: WaitChallengeProgress, bpm: number) => void;
  /** Consistency evolution feedback displayed on the Learn result summary card. */
  consistencyFeedback?: WaitResultConsistencyFeedback | null;
  /** Optional direct navigation to the next unlocked Learn lesson. */
  onNextLesson?: () => void;
  onNoteStyle: (next: NoteStyle) => void;
  onBack: () => void;
  onEditInStudio?: () => void;
};

/**
 * Unified Practice / Learn ("Treinar / Aprender") mini-game screen built on top of the main game's
 * 2D highway + 5-line rolling staff renderers:
 * - Top: 2D rolling drum lanes (Hit Line fixed on left)
 * - Bottom: 5-line rolling percussion staff (pixel-locked 1:1 with the 2D lanes above)
 * - Pre-start briefing card with challenge rules, Junto/Livre, Contagem/1º toque, and BPM
 * - Compact Mini-Game HUD with lap progress, star-threshold accuracy meter, combo, and kids mascot.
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
  backLabel = "← Partitura",
  warmup,
  targetCycles = null,
  mascotChoice = "random",
  useUniversalStickingNotation = true,
  leftHanded = false,
  handsActive,
  handsAuto = false,
  onToggleHands,
  onPassComplete,
  onChallengeComplete,
  consistencyFeedback = null,
  onNextLesson,
  onNoteStyle,
  onBack,
  onEditInStudio,
}: Props) {
  const [startMode, setStartModeState] = useState<PracticeStartMode>(() =>
    readPracticeStartMode(browserPrefs),
  );

  const [wait] = useState(
    () =>
      new WaitModeEngine(passage, {
        enabledPieces: new Set(initialEnabledPieces),
        metronome: initialMetronome,
        startMode: readPracticeStartMode(browserPrefs),
        countInStyle: "classic",
        hitWindowPreset: hitWindowPresetForExperienceMode(experienceMode),
        initialBriefing: true,
        targetCycles,
      }),
  );

  useEffect(() => {
    wait.setHitWindowPreset(hitWindowPresetForExperienceMode(experienceMode));
  }, [experienceMode, wait]);

  const [snap, setSnap] = useState<WaitSnapshot>(() => wait.snapshot());
  const trainingWakeLockActive =
    snap.status === "playing" ||
    snap.status === "waiting" ||
    snap.status === "counting_in" ||
    snap.status === "armed";
  useWakeLock(trainingWakeLockActive);
  const [localHandsActive, setLocalHandsActive] = useState(true);
  const [flashPiece, setFlashPiece] = useState<PieceId | null>(null);
  const [mascotId] = useState(() => resolveMascotForSession(mascotChoice));

  const lastReportedPassRef = useRef(0);
  const reportedChallengeRef = useRef<WaitChallengeProgress | null>(null);
  const onPassCompleteRef = useRef(onPassComplete);
  const onChallengeCompleteRef = useRef(onChallengeComplete);
  useEffect(() => {
    onPassCompleteRef.current = onPassComplete;
    onChallengeCompleteRef.current = onChallengeComplete;
  }, [onPassComplete, onChallengeComplete]);

  useEffect(() => {
    const report = snap.lastPassReport;
    if (!report || report.passNumber <= lastReportedPassRef.current) return;
    lastReportedPassRef.current = report.passNumber;
    onPassCompleteRef.current?.(report);
  }, [snap.completedPasses, snap.lastPassReport]);

  useEffect(() => {
    const result = snap.challengeResult;
    if (!result || result === reportedChallengeRef.current) return;
    reportedChallengeRef.current = result;
    onChallengeCompleteRef.current?.(result, snap.bpm);
  }, [snap.challengeResult, snap.bpm]);

  const effectiveHandsActive = handsActive ?? localHandsActive;
  const handleToggleHands = onToggleHands ?? (() => setLocalHandsActive((prev) => !prev));
  const flashTimerRef = useRef<number>(0);
  const dualStageRef = useRef<WaitDualRollingHandle>(null);

  const publishSnap = useCallback(() => {
    setSnap(wait.snapshot());
  }, [wait]);

  const nowSec = useCallback(() => engine.clock.ensure().currentTime, [engine]);

  const triggerFlash = useCallback((pieceId: PieceId) => {
    dualStageRef.current?.flashHit(pieceId);
    setFlashPiece(pieceId);
    window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => setFlashPiece(null), 130);
  }, []);

  const handlePieceInput = useCallback(
    (pieceId: PieceId, velocity: number, source: InputSource = "pointer") => {
      const ctx = engine.clock.ensure();
      if (ctx.state === "suspended") {
        void ctx.resume();
      }
      const t = ctx.currentTime;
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
      if (res.matchedStepId != null || res.judgment != null || wait.status === "armed") {
        publishSnap();
      }
    },
    [engine.clock, engine.synth, publishSnap, triggerFlash, wait],
  );

  // Intercept existing InputHub (Web MIDI + keyboard + gamepad + Alesis mapping + debounce + crosstalk)
  useEffect(() => {
    engine.input.setHitInterceptor(handlePieceInput);
    return () => {
      engine.input.setHitInterceptor(null);
      window.clearTimeout(flashTimerRef.current);
    };
  }, [engine.input, handlePieceInput]);

  // Escape returns cleanly to the sheet / roadmap / drills list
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

  // Unified AudioContext.currentTime + single requestAnimationFrame loop driving BOTH 2D & Staff canvases
  useEffect(() => {
    let frame = 0;
    let lastMs = performance.now();
    const tick = (nowMs: number) => {
      frame = requestAnimationFrame(tick);
      const dtSec = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) * 0.001));
      lastMs = nowMs;

      const status = wait.status;
      if (status === "playing" || status === "waiting" || status === "counting_in") {
        const ctx = engine.clock.ctx;
        if (ctx && ctx.state === "running") {
          const t = ctx.currentTime;
          const changed = wait.advance(t);
          const clicks = wait.collectMetronomeClicks(t, METRONOME_LOOKAHEAD_SEC);
          for (const click of clicks) {
            engine.synth.click(click.whenSec, click.accent);
          }
          if (changed) setSnap(wait.snapshot());
        }
      }

      dualStageRef.current?.drawFrame(nowMs, dtSec);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [engine.clock, engine.synth, wait]);

  const ensureAudioRunning = useCallback(async (): Promise<number | null> => {
    const ctx = engine.clock.ensure();
    if (ctx.state === "suspended") {
      try {
        await ctx.resume();
      } catch {
        return null;
      }
    }
    return ctx.currentTime;
  }, [engine.clock]);

  const handleStartChallenge = useCallback(async () => {
    const t = await ensureAudioRunning();
    if (t == null) return;
    lastReportedPassRef.current = 0;
    reportedChallengeRef.current = null;
    wait.beginFromBriefing(t);
    publishSnap();
  }, [ensureAudioRunning, publishSnap, wait]);

  const handleTogglePlay = useCallback(async () => {
    if (
      wait.status === "playing" ||
      wait.status === "waiting" ||
      wait.status === "counting_in" ||
      wait.status === "armed"
    ) {
      wait.pause();
      publishSnap();
      return;
    }
    const t = await ensureAudioRunning();
    if (t == null) return;
    if (wait.status === "briefing" || wait.status === "finished") {
      lastReportedPassRef.current = 0;
      reportedChallengeRef.current = null;
      wait.beginFromBriefing(t);
    } else {
      wait.play(t);
    }
    publishSnap();
  }, [ensureAudioRunning, publishSnap, wait]);

  const handleRestart = useCallback(() => {
    const wasRunning =
      wait.status === "playing" ||
      wait.status === "waiting" ||
      wait.status === "counting_in" ||
      wait.status === "armed";
    const t = engine.clock.ctx?.currentTime ?? nowSec();
    lastReportedPassRef.current = 0;
    reportedChallengeRef.current = null;
    wait.restart(t, wasRunning);
    publishSnap();
  }, [engine.clock, nowSec, publishSnap, wait]);

  const handleFinishFreeSession = useCallback(() => {
    wait.finishSession();
    publishSnap();
  }, [publishSnap, wait]);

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

  const handleStartMode = useCallback(
    (next: PracticeStartMode) => {
      setStartModeState(next);
      writePracticeStartMode(browserPrefs, next);
      wait.setStartMode(next, engine.clock.ctx?.currentTime);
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

  const barRangeLabel = useMemo(() => formatBarRangeLabel(passage), [passage]);
  // Highest-pitched pieces at top, kick at bottom (natural drum reading order, synced with 2D lanes)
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

  const mood = useMascotMood(
    `${passage.title}|${passage.sourceStartBar}-${passage.sourceEndBar}`,
    snap.challenge.perfect + snap.challenge.good + snap.challenge.poor,
    snap.challenge.miss,
  );
  const themeDef = getThemeById(theme);

  return (
    <div
      className="wm-screen is-rolling is-dual"
      data-theme={themeDef.id}
      data-theme-category={themeDef.category}
      data-color-scheme={themeDef.colorScheme}
      data-experience-mode={experienceMode}
      data-status={snap.status}
      data-screen="wait-mode"
      style={{ "--wait-gutter": `${WAIT_GUTTER_PX}px` } as React.CSSProperties}
    >
      {/* Clean gameplay backdrop only (zero buntings/flags behind the toolbar) */}
      <ThemeBackdrop
        theme={themeDef}
        variant="gameplay"
        quiet={snap.status === "playing"}
        fixed
      />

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
        startMode={startMode}
        noteStyle={noteStyle}
        experienceMode={experienceMode}
        theme={theme}
        onBack={onBack}
        onTogglePlay={() => void handleTogglePlay()}
        onRestart={handleRestart}
        onBpmDelta={handleBpmDelta}
        onBpmReset={handleBpmReset}
        onToggleMetronome={handleToggleMetronome}
        onDifficulty={handleDifficulty}
        onChordMode={handleChordMode}
        onStartMode={handleStartMode}
        onNoteStyle={onNoteStyle}
        onEditInStudio={onEditInStudio}
      />

      {/* Compact Mini-Game HUD strip (P1) */}
      <WaitMiniGameHud
        status={snap.status}
        cycleIndex={snap.cycleIndex}
        challenge={snap.challenge}
        experienceMode={experienceMode}
        mascotId={mascotId}
        mascotExpression={mood.expression}
        onFinishFreeSession={handleFinishFreeSession}
      />

      {/* P0: Untouchable Core — Dual Synchronized 2D Rolling Lanes (Top) + 5-Line Staff (Bottom) */}
      <main className="wm-main wm-dual-main" aria-label="Pista 2D e partitura rolante sincronizadas">
        <WaitDualRollingStage
          ref={dualStageRef}
          wait={wait}
          snap={snap}
          rows={rows}
          flashPiece={flashPiece}
          colors={colors}
          colored={colored}
          noteStyle={noteStyle}
          experienceMode={experienceMode}
          theme={theme}
          showSticking={effectiveHandsActive}
          useUniversalStickingNotation={useUniversalStickingNotation}
          leftHanded={leftHanded}
          resolveNoteHand={resolveStepNoteHand}
          onPieceHit={(piece) => handlePieceInput(piece, 110, "pointer")}
          onTogglePiece={handleTogglePiece}
        />

        {/* Pre-start Briefing / Rules Card over the parked dual stage */}
        {snap.status === "briefing" ? (
          <WaitBriefingCard
            title={passage.title}
            barRangeLabel={barRangeLabel}
            barCount={passage.barCount}
            targetCycles={targetCycles}
            bpm={snap.bpm}
            chordMode={snap.chordMode}
            startMode={startMode}
            experienceMode={experienceMode}
            mascotId={mascotId}
            onChordMode={handleChordMode}
            onStartMode={handleStartMode}
            onBpmDelta={handleBpmDelta}
            onStart={() => void handleStartChallenge()}
          />
        ) : null}

        {/* Mini-Game Completion / Free-Loop Summary Card */}
        {snap.status === "finished" && snap.challengeResult ? (
          <WaitResultCard
            title={passage.title}
            result={snap.challengeResult}
            experienceMode={experienceMode}
            mascotId={mascotId}
            consistency={consistencyFeedback}
            onReplay={() => void handleStartChallenge()}
            onNextLesson={onNextLesson}
            onBack={onBack}
            backLabel={backLabel}
          />
        ) : null}
      </main>
    </div>
  );
}
