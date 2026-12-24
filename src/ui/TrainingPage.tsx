import { useCallback, useMemo, useState } from "react";
import type { GameEngine } from "../engine/GameEngine";
import type { WaitPassReport } from "../engine/waitMode";
import { isoDay, type LessonProgress } from "../learn/progress";
import type { PieceColors } from "../pieces/colors";
import type { NoteStyle } from "../prefs/uiPrefs";
import { getThemeById, type ExperienceMode, type ThemeId } from "../theme/themes";
import { EXERCISES } from "../train/library";
import type { PieceId } from "../types/score";
import { AdultDrillsView } from "./drills/AdultDrillsView";
import { DrillPreviewDock } from "./drills/DrillPreviewDock";
import {
  buildDrillCatalog,
  buildQuickWarmup,
  drillToWaitPassage,
  pickDailyChallenge,
  type DrillItem,
} from "./drills/drillsModel";
import { KidsDrillsView } from "./drills/KidsDrillsView";
import { useDrillPreview } from "./drills/useDrillPreview";
import { ToastMessage } from "./ToastMessage";
import { useToastNotice } from "./useToastNotice";
import type { MascotChoice } from "./mascot/mood";
import type { DrillsNavContext, DrillsWaitSession } from "./navigationStack";
import { WaitModeScreen } from "./wait/WaitModeScreen";

type TrainerSession = DrillsWaitSession;

type Props = {
  theme: ThemeId;
  experienceMode?: ExperienceMode;
  engine: GameEngine;
  colors: PieceColors;
  colored: boolean;
  initialEnabledPieces: readonly PieceId[];
  initialMetronome: boolean;
  noteStyle: NoteStyle;
  onNoteStyle: (next: NoteStyle) => void;
  useUniversalStickingNotation?: boolean;
  leftHanded?: boolean;
  mascotChoice?: MascotChoice;
  songsProgress?: Readonly<Record<string, Readonly<Record<string, LessonProgress>>>>;
  lessonsProgress?: Readonly<Record<string, LessonProgress>>;
  onDrillPassComplete?: (
    drill: DrillItem,
    report: WaitPassReport,
  ) => { stars: number; accuracy: number; platinum: boolean } | null;
  onFinalBoss?: () => void;
  extraStageUnlocked?: boolean;
  onExtraStage?: () => void;
  navContext?: DrillsNavContext;
  onNavContextChange?: (patch: Partial<DrillsNavContext>) => void;
  controlledSession?: TrainerSession | null;
  onOpenSession?: (session: TrainerSession) => void;
  onUpdateSession?: (session: TrainerSession | null) => void;
  onCloseSession?: () => void;
  onBack: () => void;
  onEditInStudio?: (passage: import("../engine/waitPassage").WaitPassage) => void;
};

/**
 * Drills ("Treinos") coordinator screen.
 * Switches between KidsDrillsView (Infantil) and AdultDrillsView (Escuro / Claro),
 * shares real Web Audio preview scheduling, and launches the real WaitModeScreen ("Treinar")
 * with a clean "← Treinos" return flow.
 */
export function TrainingPage({
  theme,
  experienceMode,
  engine,
  colors,
  colored,
  initialEnabledPieces,
  initialMetronome,
  noteStyle,
  onNoteStyle,
  useUniversalStickingNotation = true,
  leftHanded = false,
  mascotChoice = "random",
  songsProgress,
  lessonsProgress,
  onDrillPassComplete,
  onFinalBoss,
  extraStageUnlocked = false,
  onExtraStage,
  navContext,
  onNavContextChange,
  controlledSession,
  onOpenSession,
  onUpdateSession,
  onCloseSession,
  onBack,
  onEditInStudio,
}: Props) {
  const [todayIso] = useState(() => isoDay(new Date()));
  const [localSession, setLocalSession] = useState<TrainerSession | null>(null);
  const isSessionControlled = controlledSession !== undefined;
  const session = isSessionControlled ? controlledSession : localSession;
  const { previewDrill, previewBpm, activeBeat, start, setBpm, stop } = useDrillPreview(engine);
  const toast = useToastNotice(4000);

  const catalog = useMemo(
    () => buildDrillCatalog(EXERCISES, { songsProgress, lessonsProgress }),
    [songsProgress, lessonsProgress],
  );
  const dailyChallenge = useMemo(() => pickDailyChallenge(catalog, todayIso), [catalog, todayIso]);
  const warmupDrills = useMemo(() => buildQuickWarmup(catalog), [catalog]);

  const handleTogglePreview = useCallback(
    (drill: DrillItem) => {
      if (previewDrill?.id === drill.id) {
        stop();
        return;
      }
      engine.clock.pause();
      start(drill);
    },
    [engine.clock, previewDrill?.id, start, stop],
  );

  const handleOpenTrainer = useCallback(
    (drill: DrillItem, bpmOverride?: number) => {
      stop();
      engine.clock.pause();
      const next: TrainerSession = { drill, bpm: bpmOverride, queue: null, index: 0 };
      if (isSessionControlled) onOpenSession?.(next);
      else setLocalSession(next);
    },
    [engine.clock, isSessionControlled, onOpenSession, stop],
  );

  const handleStartWarmup = useCallback(
    (drills: readonly DrillItem[]) => {
      if (drills.length === 0) return;
      stop();
      engine.clock.pause();
      const next: TrainerSession = { drill: drills[0], queue: drills, index: 0 };
      if (isSessionControlled) onOpenSession?.(next);
      else setLocalSession(next);
    },
    [engine.clock, isSessionControlled, onOpenSession, stop],
  );

  const handleBack = useCallback(() => {
    stop();
    onBack();
  }, [onBack, stop]);

  const activePassage = useMemo(
    () => (session ? drillToWaitPassage(session.drill.exercise, session.bpm) : null),
    [session],
  );

  const handleWarmupNext = useCallback(() => {
    const advance = (current: TrainerSession | null): TrainerSession | null => {
      if (!current?.queue) return null;
      const nextIndex = current.index + 1;
      if (nextIndex >= current.queue.length) return null;
      return {
        drill: current.queue[nextIndex],
        queue: current.queue,
        index: nextIndex,
      };
    };
    if (isSessionControlled) {
      const next = advance(session);
      if (next) onUpdateSession?.(next);
      else onCloseSession?.();
      return;
    }
    setLocalSession(advance);
  }, [isSessionControlled, onCloseSession, onUpdateSession, session]);

  const handleDrillPassComplete = useCallback(
    (report: WaitPassReport) => {
      if (!session || !onDrillPassComplete) return;
      const saved = onDrillPassComplete(session.drill, report);
      if (!saved) return;
      const badge = saved.platinum
        ? "★ PLATINA!"
        : "★".repeat(saved.stars) + "☆".repeat(3 - saved.stars);
      toast.show(`${badge} ${saved.accuracy}% • ${report.bpm} BPM`);
    },
    [onDrillPassComplete, session, toast],
  );

  if (session && activePassage) {
    const warmup = session.queue
      ? {
          step: session.index + 1,
          total: session.queue.length,
          onNext: handleWarmupNext,
        }
      : undefined;

    return (
      <>
        <WaitModeScreen
          key={`${session.drill.id}-${session.bpm ?? session.drill.bpm}-${session.index}`}
          passage={activePassage}
          engine={engine}
          colors={colors}
          colored={colored}
          initialEnabledPieces={initialEnabledPieces}
          initialMetronome={initialMetronome}
          noteStyle={noteStyle}
          experienceMode={experienceMode ?? "adult"}
          theme={theme}
          mascotChoice={mascotChoice}
          backLabel="← Treinos"
          warmup={warmup}
          useUniversalStickingNotation={useUniversalStickingNotation}
          leftHanded={leftHanded}
          onPassComplete={handleDrillPassComplete}
          onNoteStyle={onNoteStyle}
          onBack={() => (isSessionControlled ? onCloseSession?.() : setLocalSession(null))}
          onEditInStudio={onEditInStudio && activePassage ? () => onEditInStudio(activePassage) : undefined}
        />
        <ToastMessage message={toast.message} theme={theme} onDismiss={toast.dismiss} />
      </>
    );
  }

  const themeDef = getThemeById(theme);
  const resolvedMode: ExperienceMode = experienceMode ?? (themeDef.category === "kids" ? "kids" : "adult");

  return (
    <>
      {resolvedMode === "kids" ? (
        <KidsDrillsView
          theme={theme}
          catalog={catalog}
          dailyChallenge={dailyChallenge}
          colors={colors}
          mascotChoice={mascotChoice}
          useUniversalStickingNotation={useUniversalStickingNotation}
          leftHanded={leftHanded}
          previewDrillId={previewDrill?.id ?? null}
          onTogglePreview={handleTogglePreview}
          onOpenTrainer={(drill) => handleOpenTrainer(drill)}
          onFinalBoss={
            onFinalBoss
              ? () => {
                  stop();
                  onFinalBoss();
                }
              : undefined
          }
          extraStageUnlocked={extraStageUnlocked}
          onExtraStage={
            onExtraStage
              ? () => {
                  stop();
                  onExtraStage();
                }
              : undefined
          }
          navContext={navContext}
          onNavContextChange={onNavContextChange}
          onBack={handleBack}
        />
      ) : (
        <AdultDrillsView
          theme={theme}
          catalog={catalog}
          warmupDrills={warmupDrills}
          colors={colors}
          isDark={themeDef.colorScheme === "dark"}
          useUniversalStickingNotation={useUniversalStickingNotation}
          leftHanded={leftHanded}
          previewDrillId={previewDrill?.id ?? null}
          onTogglePreview={handleTogglePreview}
          onOpenTrainer={(drill) => handleOpenTrainer(drill)}
          onStartWarmup={handleStartWarmup}
          onFinalBoss={
            onFinalBoss
              ? () => {
                  stop();
                  onFinalBoss();
                }
              : undefined
          }
          extraStageUnlocked={extraStageUnlocked}
          onExtraStage={
            onExtraStage
              ? () => {
                  stop();
                  onExtraStage();
                }
              : undefined
          }
          navContext={navContext}
          onNavContextChange={onNavContextChange}
          onBack={handleBack}
        />
      )}

      <DrillPreviewDock
        drill={previewDrill}
        bpm={previewBpm}
        activeBeat={activeBeat}
        experienceMode={resolvedMode}
        theme={theme}
        onBpmChange={setBpm}
        onStop={stop}
        onOpenTrainer={(drill, bpm) => handleOpenTrainer(drill, bpm)}
      />
    </>
  );
}
