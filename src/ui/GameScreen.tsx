import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useWakeLock } from "../hooks/useWakeLock";
import { extractWaitPassage, type WaitPassage } from "../engine/waitPassage";
import { beatForSheetBar, loopSpanForBars, shouldDisableLoopOnSeek } from "../notation/sheetSeek";
import {
  IDLE_TWO_TAP_MARK,
  toggleTwoTapMark,
  type TwoTapMarkState,
} from "../notation/sheetSelection";
import {
  AUTO_STICKING_TOAST_MESSAGE,
  hasExplicitSticking,
  resolveScoreSticking,
  shouldTriggerAutoStickingToast,
} from "../notation/sticking";
import { drumActiveMeasureRange, formatTrainButtonMeta } from "../train/drumActiveMeasureRange";
import { clearLoop } from "../train/loop";
import { togglePiece } from "../train/pieces";
import { KIT_PROFILES, detectKitProfile, enableExtraPiece, type KitProfileId } from "../input/kitProfile";
import { PIECE_ORDER } from "../pieces/mapping";
import type { JudgeDifficultyId } from "../judge/difficulty";
import { computePerspectiveHudSlot } from "../layout/perspectiveHudSlot";
import { useViewportLayoutBudget } from "../layout/useViewportLayoutBudget";
import { CountInOverlay } from "./countIn/CountInOverlay";
import type { PieceColors } from "../pieces/colors";
import { LANE_ORDER, foldOpenHihat, piecesInScore, visibleLanes } from "../render/laneLayout";
import { prewarmPieceIcons } from "../render/pieceIconImage";
import { mixHex, stagePalette } from "../render/stageLook";
import {
  animateArcadePads,
  buildArcadePadGeometry,
  getHighwayMetrics,
  getHighwayTrapezoid,
  type ArcadePadGeometry,
  type PadSvgRefs,
} from "../render/arcadePads";
import { scoreById } from "../score/catalog";
import { shouldBoostFinalBossRockMood } from "../score/finalBoss";
import { overlayAnchor, type BottomSheetFlow, type LaneLayoutMode, type NoteStyle, type SheetDockPosition, type SheetFormPref } from "../prefs/uiPrefs";
import { themeHasAnimations, type ExperienceMode, type ThemeId } from "../theme/themes";
import type { PieceId, VisualMode } from "../types/score";
import { useMascotMood } from "./mascot/useMascotMood";
import { resolveMascotForSession, type MascotChoice, type PlayMascotId } from "./mascot/mood";
import { bandIconTheme } from "./trackIcon";
import { MixerPanel } from "./MixerPanel";
import { MixerPopover } from "./MixerPopover";
import { NoteStyleSwitch } from "./NoteStyleSwitch";
import { PerspectiveArcadePadsSvg } from "./PerspectiveArcadePadsSvg";
import { PieceFooter } from "./PieceFooter";
import { PerspectiveMascotHud, PlayOverlay } from "./PlayOverlay";
import { PlayTopBar } from "./PlayTopBar";
import type { AudioOutputProfileId } from "../audio/outputLatency";
import { CloseIcon, PagedStaffIcon, RangeBracketIcon, RollingStaffIcon, StaffPanelIcon } from "./toolIcons";
import { SeparationProgressBalloon } from "./SeparationProgressBalloon";
import { SheetView } from "./SheetView";
import { ToastMessage } from "./ToastMessage";
import { useToastNotice } from "./useToastNotice";
import { EditScopeModal, type EditScopeChoice } from "../studio/EditScopeModal";
import { decideEditInStudioEntry } from "../studio/sliceChart";
import { WaitModeScreen } from "./wait/WaitModeScreen";
import type { Trainer } from "./useTrainer";

export type EditInStudioRequest = {
  scope: EditScopeChoice;
  selection?: { startBar: number; endBar: number } | null;
  passage?: WaitPassage | null;
};

export type EditInStudioResult = { ok: true } | { ok: false; error: string };

export function GameScreen({
  trainer,
  pro,
  laneLayout,
  noteStyle,
  onNoteStyle,
  sheetForm,
  sheetDock = "side",
  onSheetDock,
  bottomSheetFlow = "rolling",
  onBottomSheetFlow,
  colors,
  covered,
  onMenu,
  canForkCopy = false,
  onForkCopy,
  onEditInStudio,
  onReturnToEditor,
  controlledWaitPassage,
  onOpenWaitPassage,
  onCloseWaitPassage,
  onSelectionChange,
  experienceMode = "adult",
  theme,
  mascotChoice = "random",
  showSideMascot = true,
  sheetBgColor = null,
  onSessionMascotChange,
  useUniversalStickingNotation = true,
  leftHanded = false,
  autoStickingDefault = false,
  locale = "pt-BR",
  judgeDifficulty,
  onJudgeDifficulty,
  outputProfile,
  outputLatencyMs,
  onToggleOutputProfile,
  onResyncSession,
  onPlayOverride,
  masterVolume,
  masterMuted = false,
  onMasterVolume,
  onToggleMasterMute,
  onEnabledPiecesChange,
  countAnimation,
  accessory,
  onProfile,
  onSheetForm,
  onMetronome,
  onMode,
  isFavorite,
  onToggleFavorite,
}: {
  trainer: Trainer;
  pro: boolean;
  laneLayout: LaneLayoutMode;
  noteStyle: NoteStyle;
  onNoteStyle: (style: NoteStyle) => void;
  sheetForm: SheetFormPref;
  sheetDock?: SheetDockPosition;
  onSheetDock?: (dock: SheetDockPosition) => void;
  bottomSheetFlow?: BottomSheetFlow;
  onBottomSheetFlow?: (flow: BottomSheetFlow) => void;
  colors: PieceColors;
  covered: boolean;
  onMenu: () => void;
  canForkCopy?: boolean;
  onForkCopy?: () => void;
  onEditInStudio?: (request: EditInStudioRequest) => EditInStudioResult | void;
  onReturnToEditor?: () => void;
  controlledWaitPassage?: WaitPassage | null;
  onOpenWaitPassage?: (passage: WaitPassage, selection: { start: number; end: number } | null) => void;
  onCloseWaitPassage?: () => void;
  onSelectionChange?: (selection: { start: number; end: number } | null) => void;
  experienceMode?: ExperienceMode;
  theme: ThemeId;
  mascotChoice?: MascotChoice;
  showSideMascot?: boolean;
  sheetBgColor?: string | null;
  onSessionMascotChange?: (id: PlayMascotId) => void;
  useUniversalStickingNotation?: boolean;
  leftHanded?: boolean;
  autoStickingDefault?: boolean;
  locale?: string;
  judgeDifficulty: JudgeDifficultyId;
  onJudgeDifficulty: (next: JudgeDifficultyId) => void;
  outputProfile?: AudioOutputProfileId;
  outputLatencyMs?: number;
  onToggleOutputProfile?: () => void;
  onResyncSession?: (songBpm: number) => void;
  onPlayOverride?: (songBpm: number, proceed: () => void) => void;
  masterVolume?: number;
  masterMuted?: boolean;
  onMasterVolume?: (volume: number) => void;
  onToggleMasterMute?: () => void;
  onEnabledPiecesChange?: (next: PieceId[]) => void;
  countAnimation: boolean;
  accessory: "hat" | null;
  onProfile: (profile: KitProfileId) => void;
  onSheetForm: (form: SheetFormPref) => void;
  onMetronome: (on: boolean) => void;
  onGuide?: (on: boolean) => void;
  onMode: (mode: VisualMode) => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}) {
  const { engine, hud, gameRef, upperRef, activePieces, applyPieces, commitPieces, enableAllPieces, pieceHeld } = trainer;
  const shellRef = useRef<HTMLDivElement>(null);
  const [auxSheetWanted, setAuxSheetWanted] = useState(true);
  const budget = useViewportLayoutBudget(shellRef, {
    mode: trainer.mode,
    auxSheetWanted,
    sheetDock,
    mascotEnabled: showSideMascot && trainer.mode === "rockband" && !hud.countIn,
  });
  const [bars, setBars] = useState<{ key: string; start: number; end: number } | null>(null);
  const [markModeState, setMarkModeState] = useState<{ key: string; state: TwoTapMarkState }>({
    key: "",
    state: IDLE_TWO_TAP_MARK,
  });
  const [localWaitPassage, setLocalWaitPassage] = useState<WaitPassage | null>(null);
  const isWaitControlled = controlledWaitPassage !== undefined;
  const waitPassage = isWaitControlled ? controlledWaitPassage : localWaitPassage;
  const [autoSticking, setAutoSticking] = useState(autoStickingDefault);
  const [autoStickingDefaultRef, setAutoStickingDefaultRef] = useState(autoStickingDefault);
  if (autoStickingDefaultRef !== autoStickingDefault) {
    setAutoStickingDefaultRef(autoStickingDefault);
    setAutoSticking(autoStickingDefault);
  }
  const [explicitSticking, setExplicitSticking] = useState(true);
  const toast = useToastNotice();
  const highwayMode = useRef<VisualMode>(trainer.mode === "staff" ? "rockband" : trainer.mode);
  const songKey = trainer.chart ? `${trainer.chart.artist ?? ""}|${trainer.chart.title}` : trainer.presetId;
  const activeSelection = bars?.key === songKey ? bars : null;
  const markMode: TwoTapMarkState =
    markModeState.key === songKey ? markModeState.state : IDLE_TWO_TAP_MARK;
  const handleMarkModeChange = useCallback(
    (next: TwoTapMarkState) => {
      setMarkModeState({ key: songKey, state: next });
    },
    [songKey],
  );
  const handleClearSelection = useCallback(() => {
    const { trainer: t } = latestRef.current;
    setBars(null);
    setMarkModeState({ key: songKey, state: IDLE_TWO_TAP_MARK });
    t.applyLoop(clearLoop());
    t.setLoopError("");
  }, [songKey]);
  useEffect(() => {
    onSelectionChange?.(activeSelection ? { start: activeSelection.start, end: activeSelection.end } : null);
  }, [activeSelection, onSelectionChange]);
  const mascotKey = `${songKey}|${mascotChoice}`;
  const [sessionMascot, setSessionMascot] = useState(() => ({
    key: mascotKey,
    id: resolveMascotForSession(mascotChoice),
  }));
  if (sessionMascot.key !== mascotKey) {
    setSessionMascot({ key: mascotKey, id: resolveMascotForSession(mascotChoice) });
  }
  useEffect(() => {
    onSessionMascotChange?.(sessionMascot.id);
  }, [onSessionMascotChange, sessionMascot.id]);
  const mood = useMascotMood({
    songKey,
    perfect: hud.perfect,
    good: hud.good,
    poor: hud.poor ?? 0,
    miss: hud.miss,
    songTimeSec: hud.songTimeSec ?? hud.positionSec,
    resetNonce: hud.moodResetNonce ?? 0,
  });
  const device = hud.midiDevices.find((item) => item.id === hud.midiSelectedId) ?? null;
  const profileId: KitProfileId | null = device ? detectKitProfile(device) : null;

  useEffect(() => {
    engine.setNoteStyle(noteStyle);
  }, [engine, noteStyle]);

  // Pre-warm piece icon rasters outside rAF so no frame ever stalls on SVG flushSync during playback.
  useEffect(() => {
    if (noteStyle !== "instruments") return;
    const dimToward = stagePalette(theme).dimToward;
    const timer = window.setTimeout(() => {
      for (const id of LANE_ORDER) {
        prewarmPieceIcons([id], colors, mixHex(colors[id], dimToward, 0.25));
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [colors, noteStyle, theme]);

  const skyRef = useRef<HTMLCanvasElement>(null);
  const fgRef = useRef<HTMLCanvasElement>(null);
  const stageWrapRef = useRef<HTMLDivElement>(null);
  const padRefsMap = useRef<Partial<Record<PieceId, PadSvgRefs>>>({});
  const pressedStateRef = useRef<Partial<Record<PieceId, boolean>>>({});
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 });

  const hasAnimatedTheme = themeHasAnimations(theme);
  useLayoutEffect(() => {
    engine.setStageTheme(theme);
    engine.setExperienceMode(experienceMode);
    const sky = skyRef.current;
    if (!hasAnimatedTheme || trainer.mode === "staff" || !sky) {
      engine.render.detachSky();
      return;
    }
    engine.render.attachSky(sky);
    return () => engine.render.detachSky();
  }, [engine, experienceMode, hasAnimatedTheme, theme, trainer.mode]);

  useLayoutEffect(() => {
    const fg = fgRef.current;
    if (!fg) return;
    engine.render.attachForeground(fg);
    return () => engine.render.detachForeground();
  }, [engine]);

  useEffect(() => {
    const wrap = stageWrapRef.current;
    if (!wrap) return;
    const measure = () => {
      const width = wrap.clientWidth;
      const height = wrap.clientHeight;
      setStageSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    onProfile(profileId ?? "generic");
  }, [onProfile, profileId]);

  useEffect(() => {
    engine.setPieceListener((piece) => {
      if (!profileId || pieceHeld(piece)) return;
      const next = enableExtraPiece(activePieces, KIT_PROFILES[profileId], piece);
      if (next) {
        applyPieces(next);
        onEnabledPiecesChange?.(next);
      }
    });
    return () => engine.setPieceListener(null);
  }, [engine, profileId, activePieces, applyPieces, pieceHeld, onEnabledPiecesChange]);

  const kitPieces = KIT_PROFILES[profileId ?? "generic"].pieces;
  const songNotes = engine.loop.score?.notes;
  const lanes = useMemo(
    () => visibleLanes({ mode: laneLayout, songPieces: piecesInScore(songNotes ?? []), kitPieces }),
    [laneLayout, songNotes, kitPieces],
  );
  const foldedLanes = useMemo(() => foldOpenHihat(lanes), [lanes]);
  const enabledSet = useMemo(() => new Set<PieceId>(activePieces), [activePieces]);
  const padGeometries = useMemo<ArcadePadGeometry[]>(() => {
    if (trainer.mode !== "rockband" || stageSize.width <= 0 || stageSize.height <= 0 || foldedLanes.length === 0) {
      return [];
    }
    const metrics = getHighwayMetrics(stageSize.width, stageSize.height, foldedLanes.length);
    return foldedLanes.map((pieceId, idx) =>
      buildArcadePadGeometry(metrics, pieceId, idx, foldedLanes.length),
    );
  }, [trainer.mode, stageSize.width, stageSize.height, foldedLanes]);

  const perspectiveHudSlot = useMemo(() => {
    if (trainer.mode !== "rockband" || stageSize.width <= 0 || stageSize.height <= 0) {
      return null;
    }
    const trapezoid = getHighwayTrapezoid(stageSize.width, stageSize.height, Math.max(1, foldedLanes.length));
    return computePerspectiveHudSlot({
      trapezoid,
      stageWidth: stageSize.width,
      stageHeight: stageSize.height,
    });
  }, [trainer.mode, stageSize.width, stageSize.height, foldedLanes.length]);

  const showPerspectiveMascot =
    showSideMascot &&
    trainer.mode === "rockband" &&
    !hud.countIn &&
    perspectiveHudSlot?.placement === "perspective-corner";

  useLayoutEffect(() => {
    engine.setLanes(foldedLanes);
    engine.setPieceColors(colors);
  }, [engine, foldedLanes, colors]);

  useLayoutEffect(() => {
    pressedStateRef.current = {};
    if (trainer.mode !== "rockband" || padGeometries.length === 0) {
      engine.render.attachPadAnimator(null);
      return;
    }
    engine.render.attachPadAnimator((nowMs, hitTimes) => {
      animateArcadePads(nowMs, padGeometries, padRefsMap.current, pressedStateRef.current, hitTimes);
    });
    return () => engine.render.attachPadAnimator(null);
  }, [engine, trainer.mode, padGeometries]);

  const anchor = overlayAnchor(trainer.mode, "right");
  const title = songTitle(trainer);
  const boostRockMood = shouldBoostFinalBossRockMood({
    songTitle: title,
    sectionName: hud.nextSection.current,
    combo: hud.combo,
    playing: hud.playing,
  });
  const mascotExpression =
    boostRockMood && mood.expression !== "frustrated" ? "rock" : mood.expression;
  const mascotMeter = boostRockMood ? Math.max(mood.meter, 94) : mood.meter;
  const rockStreakActive = hud.playing && (mascotExpression === "rock" || hud.combo >= 20);
  useEffect(() => {
    engine.setRockActive(rockStreakActive);
  }, [engine, rockStreakActive]);
  const hasAudio = trainer.stemsReady;
  const songBpm = trainer.chart?.tempo[0]?.bpm ?? scoreById(trainer.presetId)?.bpm ?? trainer.bpm;
  const visible = budget.visiblePane;
  const scoreOpen = visible !== "highway";
  const sheetInBottom = visible === "both" && trainer.mode !== "staff" && sheetDock === "bottom";
  const beats = engine.loop.score?.timeSignature[0] ?? 4;
  const separating = trainer.separatePhase === "download" || trainer.separatePhase === "separate";

  const latestRef = useRef({ onMode, budget, trainer, activePieces });
  useLayoutEffect(() => {
    latestRef.current = { onMode, budget, trainer, activePieces };
  });

  const applyMode = useCallback((id: VisualMode) => {
    const { trainer: t, onMode: notifyMode } = latestRef.current;
    if (t.mode !== "staff") highwayMode.current = t.mode;
    t.setMode(id);
    engine.setMode(id);
    notifyMode(id);
  }, [engine]);

  const toggleScore = useCallback(() => {
    const { trainer: t, budget: b } = latestRef.current;
    if (t.mode === "staff") {
      applyMode(highwayMode.current);
      return;
    }
    if (!b.canShowAuxSheet) return;
    setAuxSheetWanted((prev) => !prev);
  }, [applyMode]);

  const onBars = useCallback((start: number, end: number) => {
    const { trainer: t } = latestRef.current;
    setBars({ key: songKey, start, end });
    const span = loopSpanForBars(
      start,
      end,
      beats,
      (beat) => engine.clock.audioTimeForBeat(beat),
      hasAudio ? songBpm : t.bpm,
    );
    t.applyLoop({ aSec: span.aSec, bSec: span.bSec, enabled: t.loop.enabled });
    t.setLoopError("");
  }, [beats, engine, hasAudio, songBpm, songKey]);

  const onSeekBar = useCallback((bar: number, keepSelection = false, beatInBar?: number) => {
    const { trainer: t } = latestRef.current;
    const targetBeat = beatForSheetBar(bar, beats) + (beatInBar ?? 0);
    if (!keepSelection) {
      const targetSec = engine.clock.audioTimeForBeat(targetBeat);
      if (shouldDisableLoopOnSeek(t.loop, targetSec)) {
        t.applyLoop(clearLoop());
        setBars(null);
      } else if (!t.loop.enabled) {
        if (t.loop.aSec != null || t.loop.bSec != null) t.applyLoop(clearLoop());
        setBars(null);
      }
    }
    engine.seekToBeat(targetBeat);
  }, [beats, engine]);

  const handlePadClick = useCallback((pieceId: PieceId) => {
    engine.input.emit(pieceId, 110);
  }, [engine]);

  const handleTogglePiece = useCallback((id: PieceId) => {
    const next = togglePiece(latestRef.current.activePieces, id);
    commitPieces(next);
    onEnabledPiecesChange?.(next);
  }, [commitPieces, onEnabledPiecesChange]);

  const handleEnableAllPieces = useCallback(() => {
    enableAllPieces();
    onEnabledPiecesChange?.([...PIECE_ORDER]);
  }, [enableAllPieces, onEnabledPiecesChange]);

  const rawScore = engine.loop.score;
  const scoreHasExplicitSticking = useMemo(
    () => Boolean(rawScore) && hasExplicitSticking(rawScore?.notes ?? []),
    [rawScore],
  );
  const handsAuto = Boolean(rawScore) && !scoreHasExplicitSticking;
  const handsActive = handsAuto ? autoSticking : explicitSticking;
  const sheetScore = useMemo(
    () => (rawScore ? resolveScoreSticking(rawScore, handsAuto && autoSticking) : null),
    [rawScore, handsAuto, autoSticking],
  );

  // Sync sticking visibility, auto-sticking heuristic, R/L vs D/E notation, and left-handed mirroring to 2D & 3D canvas tracks
  useEffect(() => {
    engine.setStickingOptions({
      showSticking: handsActive,
      autoSticking: handsAuto && autoSticking,
      useUniversalNotation: useUniversalStickingNotation,
      leftHanded,
      locale,
    });
  }, [engine, handsActive, handsAuto, autoSticking, useUniversalStickingNotation, leftHanded, locale, rawScore, songKey]);

  const handleToggleHands = useCallback(() => {
    if (handsAuto) {
      setAutoSticking((prev) => {
        const next = !prev;
        if (shouldTriggerAutoStickingToast(prev, next)) {
          toast.show(AUTO_STICKING_TOAST_MESSAGE);
        }
        return next;
      });
      return;
    }
    setExplicitSticking((prev) => !prev);
  }, [handsAuto, toast]);

  // Compute full-song drum-active measure span from ALL chart drum notes (independent of muted dock pieces).
  const drumActiveRange = useMemo(() => {
    if (!rawScore) return null;
    return drumActiveMeasureRange({
      notes: rawScore.notes,
      timeSignature: rawScore.timeSignature,
      timeSignatures: trainer.chart?.timeSignatures,
      resolution: trainer.chart?.resolution,
      scoreBeatsPerBar: rawScore.timeSignature[0],
    });
  }, [rawScore, trainer.chart?.resolution, trainer.chart?.timeSignatures]);

  const trainMeta = useMemo(
    () =>
      formatTrainButtonMeta({
        selection: activeSelection ? { start: activeSelection.start, end: activeSelection.end } : null,
        drumActiveRange,
      }),
    [activeSelection, drumActiveRange],
  );

  const handleOpenWaitMode = useCallback(() => {
    const score = engine.loop.score;
    if (!score) return;
    let startBar: number;
    let endBar: number;
    let startBeat: number;
    let endBeat: number;

    if (activeSelection) {
      startBar = Math.min(activeSelection.start, activeSelection.end);
      endBar = Math.max(activeSelection.start, activeSelection.end);
      startBeat = startBar * beats;
      endBeat = (endBar + 1) * beats;
    } else if (drumActiveRange) {
      startBeat = drumActiveRange.startBeat;
      endBeat = drumActiveRange.endBeat;
      startBar = Math.max(0, Math.floor(startBeat / Math.max(1, beats) + 1e-6));
      endBar = Math.max(startBar, Math.ceil((endBeat - 1e-6) / Math.max(1, beats)) - 1);
    } else {
      return;
    }

    const { trainer: t } = latestRef.current;
    engine.clock.pause();
    const beatDur = engine.clock.beatDuration(startBeat);
    const baseBpm = beatDur > 0 ? 60 / beatDur : hasAudio ? songBpm : t.bpm;
    const effectiveBpm = Math.round(baseBpm * (hasAudio ? t.speed : 1));
    const startSec = Math.max(0, engine.clock.audioTimeForBeat(startBeat));
    const endSec = Math.max(startSec + 0.1, engine.clock.audioTimeForBeat(endBeat));
    const songAudioSpan = hasAudio
      ? { startSec, endSec, baseBpm: Math.max(30, baseBpm) }
      : null;
    const nextPassage = extractWaitPassage({
      title,
      score,
      startBar,
      endBar,
      bpm: effectiveBpm,
      songAudioSpan,
    });
    if (isWaitControlled) {
      onOpenWaitPassage?.(nextPassage, { start: startBar, end: endBar });
    } else {
      setLocalWaitPassage(nextPassage);
    }
  }, [activeSelection, beats, drumActiveRange, engine, hasAudio, isWaitControlled, onOpenWaitPassage, songBpm, title]);

  const [pendingScope, setPendingScope] = useState<{
    startBar: number;
    endBar: number;
    passage: WaitPassage | null;
  } | null>(null);

  const activeWaitPassage = covered ? null : waitPassage;
  const activePendingScope = covered ? null : pendingScope;

  const gameplayWakeLockActive =
    separating || (!covered && activeWaitPassage == null && (hud.playing || Boolean(hud.countIn)));
  useWakeLock(gameplayWakeLockActive);

  // Protect in-progress stem separation from accidental tab reload/close.
  useEffect(() => {
    if (!separating) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [separating]);

  // Surface on-demand separation start/done/cancel/error notices via the central non-blocking toast.
  const seenSepNoticeRef = useRef(0);
  useEffect(() => {
    const notice = trainer.separationNotice;
    if (!notice || notice.id === seenSepNoticeRef.current) return;
    seenSepNoticeRef.current = notice.id;
    toast.show(notice.message, notice.tone === "info" ? 6500 : 5000, notice.tone);
  }, [toast, trainer.separationNotice]);

  const handleCloseWaitMode = useCallback(() => {
    if (isWaitControlled) onCloseWaitPassage?.();
    else setLocalWaitPassage(null);
    setPendingScope(null);
  }, [isWaitControlled, onCloseWaitPassage]);

  const dispatchEditInStudio = useCallback(
    (request: EditInStudioRequest) => {
      if (!onEditInStudio) {
        if (request.scope === "full" && onForkCopy) {
          onForkCopy();
          return;
        }
        toast.show("Não foi possível abrir o Estúdio agora.");
        return;
      }
      try {
        const result = onEditInStudio(request);
        if (result && !result.ok) {
          toast.show(result.error);
          return;
        }
        setPendingScope(null);
        // Keep controlled Wait Mode entry in navigationStack so Back returns right here.
        if (!isWaitControlled) setLocalWaitPassage(null);
      } catch (err) {
        toast.show(
          err instanceof Error
            ? `Erro ao abrir no Estúdio: ${err.message}`
            : "Erro inesperado ao abrir esta música no Estúdio.",
        );
      }
    },
    [isWaitControlled, onEditInStudio, onForkCopy, toast],
  );

  const handleTopBarForkCopy = useCallback(() => {
    const decision = decideEditInStudioEntry(activeSelection);
    if (decision.action === "prompt-scope") {
      setPendingScope({ startBar: decision.startBar, endBar: decision.endBar, passage: null });
      return;
    }
    dispatchEditInStudio({ scope: "full", selection: null });
  }, [activeSelection, dispatchEditInStudio]);

  const handleWaitEditInStudio = useCallback(() => {
    if (!waitPassage) {
      toast.show("Nenhum trecho carregado para editar no Estúdio.");
      return;
    }
    const decision = decideEditInStudioEntry({
      start: waitPassage.sourceStartBar,
      end: waitPassage.sourceEndBar,
    });
    if (decision.action === "prompt-scope") {
      setPendingScope({
        startBar: decision.startBar,
        endBar: decision.endBar,
        passage: waitPassage,
      });
      return;
    }
    dispatchEditInStudio({ scope: "full", selection: null, passage: waitPassage });
  }, [dispatchEditInStudio, toast, waitPassage]);

  const handleConfirmEditScope = useCallback(
    (choice: EditScopeChoice) => {
      if (!pendingScope) return;
      const { startBar, endBar, passage } = pendingScope;
      setPendingScope(null);
      dispatchEditInStudio({
        scope: choice,
        selection: { startBar, endBar },
        passage,
      });
    },
    [dispatchEditInStudio, pendingScope],
  );

  return (
    <>
    <div
      ref={shellRef}
      className={`play-shell${covered || activeWaitPassage != null ? " is-covered" : ""}`}
      data-view={trainer.mode}
      data-compact={budget.compactHeader ? "1" : "0"}
      data-orientation={budget.orientation}
      data-separate={trainer.separatePhase}
      data-separate-detail={trainer.separateDetail}
      data-separate-backend={trainer.desk.backend}
      data-separate-hint={trainer.separateHint}
      data-audio-error={trainer.audioError}
      inert={covered || activeWaitPassage != null ? true : undefined}
    >
      <PlayTopBar
        title={title}
        isFavorite={isFavorite}
        onToggleFavorite={onToggleFavorite}
        canEdit={canForkCopy}
        canForkCopy={canForkCopy}
        onForkCopy={onEditInStudio || onForkCopy ? handleTopBarForkCopy : undefined}
        onReturnToEditor={onReturnToEditor}
        judgeDifficulty={judgeDifficulty}
        onJudgeDifficulty={onJudgeDifficulty}
        outputProfile={outputProfile}
        outputLatencyMs={outputLatencyMs}
        onToggleOutputProfile={onToggleOutputProfile}
        onResyncSession={onResyncSession ? () => onResyncSession(songBpm) : undefined}
        playing={hud.playing}
        countIn={Boolean(hud.countIn)}
        loop={trainer.loop}
        loopError={trainer.loopError}
        songBpm={songBpm}
        rate={trainer.speed}
        freeBpm={trainer.bpm}
        hasAudio={hasAudio}
        metronome={trainer.metronome}
        experienceMode={experienceMode}
        theme={theme}
        handsActive={handsActive}
        handsAuto={handsAuto}
        onToggleHands={handleToggleHands}
        mode={trainer.mode}
        scoreOpen={scoreOpen}
        scoreLabel={scoreOpen ? "Ocultar partitura" : "Mostrar partitura"}
        showScoreToggle={budget.showAuxSheetToggle}
        compact={budget.compactHeader}
        onMenu={onMenu}
        onEdit={onEditInStudio || onForkCopy ? handleTopBarForkCopy : undefined}
        onPlay={() => {
          if (!hud.playing && !hud.countIn && onPlayOverride) {
            onPlayOverride(songBpm, () => void trainer.onPlay());
            return;
          }
          void trainer.onPlay();
        }}
        onStop={() => engine.stopReset()}
        onLoop={(marks, error) => {
          trainer.applyLoop(marks);
          trainer.setLoopError(error);
        }}
        onTempo={(bpm, rate) => {
          if (hasAudio) {
            trainer.applySpeed(rate);
          } else {
            trainer.applyFreeBpm(bpm);
          }
        }}
        onMetronome={onMetronome}
        onMode={applyMode}
        onToggleScore={toggleScore}
        mixer={
          <MixerPopover
            dynamicMix={trainer.dynamicMix}
            mix={trainer.trackMix}
            volumes={trainer.trackVolumes}
            midiDrumMix={trainer.midiDrumMix}
            masterVolume={masterVolume}
            masterMuted={masterMuted}
            onMasterVolume={onMasterVolume}
            onToggleMasterMute={onToggleMasterMute}
            onResetVolumes={trainer.resetAllVolumes}
            pieceColors={colors}
            separating={separating}
            progress={separating ? trainer.separateDetail : ""}
            blocked={trainer.separateBlocked || trainer.separateHint}
            resumeCheckpoint={trainer.separationCheckpoint}
            iconTheme={bandIconTheme(theme, experienceMode)}
            onSourceChange={trainer.setPlaySource}
            onMute={trainer.toggleTrackMute}
            onSolo={trainer.toggleTrackSolo}
            onVolume={trainer.setTrackVolume}
            onToggleMidiDrumGroup={trainer.toggleMidiDrumGroup}
            onMidiDrumGroupVolume={trainer.setMidiDrumGroupVolume}
            onToggleAllMidiDrums={trainer.toggleAllMidiDrums}
            onMidiDrumMasterVolume={trainer.setMidiDrumMasterVolume}
            onSeparate={trainer.canSeparate ? () => void trainer.separateSong() : undefined}
            onCancelSeparate={separating ? trainer.cancelSeparation : undefined}
          >
            <MixerPanel
              difficulties={trainer.difficulties}
              difficulty={trainer.importer.difficulty}
              tracks={trainer.chartTracks}
              track={trainer.chartTrack}
              listenMode={trainer.listenMode}
              listenOptions={trainer.listenOptions}
              separatePhase={trainer.separatePhase}
              separateDetail={trainer.separateDetail}
              separateHint={trainer.separateHint}
              separateBlocked={trainer.separateBlocked}
              resumeCheckpoint={trainer.separationCheckpoint}
              canSeparate={trainer.canSeparate}
              backingName={trainer.backingName}
              audioOn={hasAudio}
              offsetMs={trainer.chart?.offsetMs ?? trainer.desk.offsetMs}
              note={trainer.syncNote}
              error={trainer.audioError}
              onDifficulty={trainer.chooseDifficulty}
              onTrack={trainer.chooseTrack}
              onListen={trainer.chooseListen}
              onSeparate={() => void trainer.separateSong()}
              onCancelSeparate={trainer.cancelSeparation}
              onLoad={(file) => void trainer.loadBacking(file)}
              onShift={trainer.shiftOffset}
              onOffset={(ms) => trainer.noteOffset(ms)}
              onTest={() => void trainer.testAudio()}
            />
          </MixerPopover>
        }
      />
      <div
        className="stage-split"
        data-pane={visible}
        data-axis={sheetInBottom ? "column" : "row"}
        data-sheet-dock={sheetInBottom ? "bottom" : "side"}
        data-screen="play"
        style={visible === "both" && !sheetInBottom ? { gridTemplateColumns: budget.splitColumns } : undefined}
      >
        {hasAnimatedTheme && trainer.mode !== "staff" ? <canvas ref={skyRef} className="stage-sky" aria-hidden="true" /> : null}
        <section
          className={`highway-pane${trainer.mode === "staff" ? " is-sheet" : ""}`}
          data-highway={trainer.mode}
          data-extras={trainer.mode === "melodics" && extraPieces(lanes).length > 0 ? "1" : "0"}
          aria-label="Pista"
        >
          {trainer.mode === "melodics" ? (
            <LaneRail lanes={lanes} flashPiece={hud.flashPiece} colors={colors} activePieces={activePieces} onToggle={handleTogglePiece} onEnableAll={handleEnableAllPieces} />
          ) : null}
          <div ref={stageWrapRef} className="highway-stage">
            <canvas ref={gameRef} className="game-canvas" />
            {trainer.mode === "rockband" ? (
              <PerspectiveArcadePadsSvg
                width={stageSize.width}
                height={stageSize.height}
                geometries={padGeometries}
                colors={colors}
                enabledPieces={enabledSet}
                theme={theme}
                padRefsMap={padRefsMap}
                onPadClick={handlePadClick}
              />
            ) : null}
            <canvas ref={fgRef} className="fg-canvas" />
            {showPerspectiveMascot && perspectiveHudSlot ? (
              <PerspectiveMascotHud
                id={sessionMascot.id}
                expression={mascotExpression}
                meter={mascotMeter}
                combo={hud.combo}
                score={hud.score}
                slot={perspectiveHudSlot}
                pro={pro}
                hud={hud}
              />
            ) : null}
            {trainer.mode === "rockband" ? (
              <PlayOverlay
                hud={hud}
                pro={pro}
                anchor={anchor}
                experienceMode={experienceMode}
                theme={theme}
                mascot={null}
                expression={mascotExpression}
                meter={mascotMeter}
                hideCombo={showPerspectiveMascot}
                hudMode={perspectiveHudSlot?.placement ?? "edge-dock"}
              />
            ) : null}
          </div>
          <canvas ref={upperRef} className="upper-canvas" hidden />
          {visible !== "sheet" ? <NoteStyleSwitch noteStyle={noteStyle} theme={theme} onChange={onNoteStyle} /> : null}
          {trainer.mode !== "rockband" ? (
            <PlayOverlay
              hud={hud}
              pro={pro}
              anchor={anchor}
              experienceMode={experienceMode}
              theme={theme}
              mascot={null}
              expression={mood.expression}
              meter={mood.meter}
            />
          ) : null}
          {hud.countIn ? (
            <CountInOverlay
              view={hud.countIn}
              clock={engine.clock}
              character={sessionMascot.id}
              animate={countAnimation}
              accessory={accessory}
            />
          ) : null}
        </section>
        <section className={`sheet-pane${sheetInBottom ? " is-bottom" : ""}`} aria-label="Partitura">
          {sheetInBottom ? (
            <div className="sheet-bottom-dock-controls" role="group" aria-label="Controles da partitura inferior">
              <button
                type="button"
                className={`sheet-mark-btn${markMode.active ? " is-active" : ""}`}
                aria-pressed={markMode.active}
                aria-label={markMode.active ? "Cancelar marcação de trecho" : "Marcar trecho (2 toques)"}
                title={markMode.active ? "Cancelar marcação de trecho" : "Marcar trecho (2 toques)"}
                onClick={() => handleMarkModeChange(toggleTwoTapMark(markMode))}
              >
                <RangeBracketIcon />
                <span>Marcar</span>
              </button>
              {activeSelection ? (
                <button
                  type="button"
                  className="sheet-clear-sel-btn"
                  aria-label="Limpar seleção"
                  title="Limpar seleção"
                  onClick={handleClearSelection}
                >
                  <CloseIcon />
                </button>
              ) : null}
              <button
                type="button"
                className="sheet-train-btn"
                disabled={trainMeta.disabled}
                aria-label={trainMeta.tooltip}
                title={trainMeta.tooltip}
                onClick={handleOpenWaitMode}
              >
                <span>Treinar</span>
                {trainMeta.rangeLabel && !trainMeta.disabled ? (
                  <span className="sheet-train-range">{trainMeta.rangeLabel}</span>
                ) : null}
              </button>
              {onBottomSheetFlow ? (
                <button
                  type="button"
                  className={`sheet-bottom-flow-btn round-btn${bottomSheetFlow === "rolling" ? " is-on" : ""}`}
                  data-bottom-sheet-flow={bottomSheetFlow}
                  aria-pressed={bottomSheetFlow === "rolling"}
                  aria-label={
                    bottomSheetFlow === "rolling"
                      ? "Partitura rolante contínua (trocar para por linha fixa)"
                      : "Partitura fixa por linha (trocar para rolante contínua)"
                  }
                  title={
                    bottomSheetFlow === "rolling"
                      ? "Rolando (contínuo) — clique para Por linha"
                      : "Por linha (fixa) — clique para Rolando"
                  }
                  onClick={() => onBottomSheetFlow(bottomSheetFlow === "rolling" ? "paged" : "rolling")}
                >
                  {bottomSheetFlow === "rolling" ? <RollingStaffIcon /> : <PagedStaffIcon />}
                </button>
              ) : null}
              {onSheetDock ? (
                <button
                  type="button"
                  className="sheet-bottom-to-side-btn round-btn"
                  aria-label="Mover partitura para a lateral"
                  title="Mover partitura para a lateral"
                  onClick={() => onSheetDock("side")}
                >
                  <StaffPanelIcon />
                </button>
              ) : null}
            </div>
          ) : null}
          <SheetView
            score={sheetScore}
            form={sheetForm}
            colored={trainer.coloredNotes}
            colors={colors}
            looping={!engine.loop.once}
            clock={engine.clock}
            selection={activeSelection}
            enabledPieces={activePieces}
            experienceMode={experienceMode}
            theme={theme}
            showSticking={handsActive}
            useUniversalStickingNotation={useUniversalStickingNotation}
            leftHanded={leftHanded}
            trainDisabled={trainMeta.disabled}
            trainTooltip={trainMeta.tooltip}
            trainRangeLabel={trainMeta.rangeLabel}
            onTrain={handleOpenWaitMode}
            onClearSelection={handleClearSelection}
            markMode={markMode}
            onMarkModeChange={handleMarkModeChange}
            onEditInStudio={canForkCopy && (onEditInStudio || onForkCopy) ? handleTopBarForkCopy : undefined}
            onDockBottom={onSheetDock && trainer.mode !== "staff" ? () => onSheetDock("bottom") : undefined}
            leanBottom={sheetInBottom}
            bottomFlow={bottomSheetFlow}
            onForm={onSheetForm}
            onSelect={onBars}
            onSeek={onSeekBar}
            collapseLabel="Recolher partitura"
            onCollapse={toggleScore}
          />
        </section>
      </div>

      {trainer.mode === "melodics" || sheetInBottom ? null : (
        <div className="dock-anchor">
          <PieceFooter
            flashPiece={hud.flashPiece}
            colors={colors}
            activePieces={activePieces}
            onToggle={handleTogglePiece}
            onEnableAll={handleEnableAllPieces}
          />
        </div>
      )}
      {separating ? (
        <SeparationProgressBalloon
          detail={trainer.separateDetail}
          progress={trainer.separateProgress}
          inMidiMode={trainer.listenMode === "none"}
          onPlayMidiNow={() => trainer.setPlaySource("midi")}
          onCancel={trainer.cancelSeparation}
        />
      ) : null}
    </div>
    {activeWaitPassage ? (
      <WaitModeScreen
        passage={activeWaitPassage}
        engine={engine}
        colors={colors}
        colored={trainer.coloredNotes}
        initialEnabledPieces={activePieces}
        initialMetronome={trainer.metronome}
        noteStyle={noteStyle}
        experienceMode={experienceMode}
        theme={theme}
        mascotChoice={sessionMascot.id}
        showMascot={showSideMascot}
        sheetBgColor={sheetBgColor}
        useUniversalStickingNotation={useUniversalStickingNotation}
        leftHanded={leftHanded}
        handsActive={handsActive}
        handsAuto={handsAuto}
        onToggleHands={handleToggleHands}
        onNoteStyle={onNoteStyle}
        onBack={handleCloseWaitMode}
        onEditInStudio={onEditInStudio && activeWaitPassage ? handleWaitEditInStudio : undefined}
      />
    ) : null}
    {activePendingScope ? (
      <EditScopeModal
        songLabel={title}
        startBar={activePendingScope.startBar}
        endBar={activePendingScope.endBar}
        onSelect={handleConfirmEditScope}
        onClose={() => setPendingScope(null)}
      />
    ) : null}
    <ToastMessage message={toast.message} tone={toast.tone} theme={theme} onDismiss={toast.dismiss} />
    </>
  );
}

/** Dock pieces that are not a 2D lane. They stay tappable above the lanes. */
function extraPieces(lanes: readonly PieceId[]): PieceId[] {
  const shown = new Set(foldOpenHihat(lanes));
  shown.add("hihat_open");
  shown.add("hihat_pedal");
  return LANE_ORDER.filter((id) => !shown.has(id));
}

function LaneRail({
  lanes,
  flashPiece,
  colors,
  activePieces,
  onToggle,
  onEnableAll,
}: {
  lanes: readonly PieceId[];
  flashPiece: PieceId | null;
  colors: PieceColors;
  activePieces: readonly PieceId[];
  onToggle: (id: PieceId) => void;
  onEnableAll: () => void;
}) {
  const column = foldOpenHihat(lanes.length > 0 ? lanes : LANE_ORDER);
  const extras = lanes.length > 0 ? extraPieces(lanes) : [];
  return (
    <>
      {extras.length > 0 ? (
        <PieceFooter
          flashPiece={flashPiece}
          colors={colors}
          activePieces={activePieces}
          slots={extras}
          orientation="row"
          showEye={false}
          className="lane-rail-extra"
          onToggle={onToggle}
          onEnableAll={onEnableAll}
        />
      ) : null}
      <div className="lane-rail" data-lanes={column.length}>
        <PieceFooter
          flashPiece={flashPiece}
          colors={colors}
          activePieces={activePieces}
          slots={column}
          orientation="column"
          showEye
          onToggle={onToggle}
          onEnableAll={onEnableAll}
        />
      </div>
    </>
  );
}

function songTitle(trainer: Trainer): string {
  const { chart, presetId } = trainer;
  if (chart) return chart.artist ? `${chart.artist} — ${chart.title}` : chart.title;
  return scoreById(presetId)?.title ?? "Treino livre";
}
