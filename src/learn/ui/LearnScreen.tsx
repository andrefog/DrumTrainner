import { useCallback, useEffect, useMemo, useState } from "react";
import { resolveTargetLaps } from "../../engine/consistency";
import type { GameEngine } from "../../engine/GameEngine";
import { canAdvanceRoadmapAtBpm } from "../../engine/practiceLearnKit";
import {
  waitPassToSessionSummary,
  type WaitChallengeProgress,
} from "../../engine/waitMode";
import type { PieceColors } from "../../pieces/colors";
import type { NoteStyle } from "../../prefs/uiPrefs";
import { getThemeById, type ExperienceMode, type ThemeId } from "../../theme/themes";
import type { PieceId } from "../../types/score";
import type { MascotChoice } from "../../ui/mascot/mood";
import { ToastMessage } from "../../ui/ToastMessage";
import { useToastNotice } from "../../ui/useToastNotice";
import { WaitModeScreen } from "../../ui/wait/WaitModeScreen";
import type { WaitResultConsistencyFeedback } from "../../ui/wait/WaitMiniGameOverlays";
import { lessonToWaitPassage } from "../chart";
import { lessonById } from "../curriculum";
import type { LearnKit } from "../kit";
import type { ActiveProfileProvider } from "../profile";
import type { ProgressStore } from "../progress";
import type { RewardEvent } from "../rewards";
import { useLearnKit } from "../useLearnKit";
import { Party } from "./Party";
import { rewardLines } from "./playerMachine";
import { AdultRoadmapView, type AdultRoadmapTab } from "./roadmap/AdultRoadmapView";
import { KidsRoadmapView, type KidsRoadmapTab } from "./roadmap/KidsRoadmapView";
import { buildRoadmapModel } from "./roadmap/roadmapModel";
import "./learn.css";

type Pane = { kind: "roadmap" } | { kind: "play"; lessonId: string } | { kind: "party" };

export function LearnScreen({
  progress,
  profile,
  engine,
  colors,
  colored,
  initialEnabledPieces,
  initialMetronome,
  noteStyle,
  onNoteStyle,
  useUniversalStickingNotation = true,
  leftHanded = false,
  mascotChoice,
  experienceMode,
  theme,
  onTheme,
  onFinalBoss,
  extraStageUnlocked = false,
  onExtraStage,
  accessory,
  controlledKidsTab,
  onKidsTabChange,
  controlledAdultTab,
  onAdultTabChange,
  controlledLessonId,
  onOpenLesson,
  onCloseLesson,
  onClose,
  onEditInStudio,
}: {
  progress: ProgressStore;
  profile: ActiveProfileProvider;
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
  experienceMode?: ExperienceMode;
  theme: ThemeId;
  onTheme?: (next: ThemeId) => void;
  onFinalBoss?: () => void;
  extraStageUnlocked?: boolean;
  onExtraStage?: () => void;
  accessory: "hat" | null;
  controlledKidsTab?: KidsRoadmapTab;
  onKidsTabChange?: (tab: KidsRoadmapTab) => void;
  controlledAdultTab?: AdultRoadmapTab;
  onAdultTabChange?: (tab: AdultRoadmapTab) => void;
  controlledLessonId?: string | null;
  onOpenLesson?: (lessonId: string) => void;
  onCloseLesson?: () => void;
  onClose: () => void;
  onEditInStudio?: (passage: import("../../engine/waitPassage").WaitPassage) => void;
}) {
  const kit = useLearnKit({ progress });
  const toast = useToastNotice(4200);
  useEffect(() => {
    const id = profile.activeId();
    if (id && progress.active()?.id !== id) progress.select(id);
  }, [progress, profile]);

  const [localPane, setLocalPane] = useState<Pane>({ kind: "roadmap" });
  const [localKidsTab, setLocalKidsTab] = useState<KidsRoadmapTab>(controlledKidsTab ?? "path");
  const [localAdultTab, setLocalAdultTab] = useState<AdultRoadmapTab>(controlledAdultTab ?? "path");
  const isLessonControlled = controlledLessonId !== undefined;
  const pane: Pane =
    localPane.kind === "party"
      ? localPane
      : isLessonControlled
        ? controlledLessonId
          ? { kind: "play", lessonId: controlledLessonId }
          : { kind: "roadmap" }
        : localPane;
  const kidsTab = controlledKidsTab ?? localKidsTab;
  const adultTab = controlledAdultTab ?? localAdultTab;
  const setKidsTab = (next: KidsRoadmapTab) => {
    setLocalKidsTab(next);
    onKidsTabChange?.(next);
  };
  const setAdultTab = (next: AdultRoadmapTab) => {
    setLocalAdultTab(next);
    onAdultTabChange?.(next);
  };
  const [loot, setLoot] = useState<string[]>([]);
  const [sessionEvents, setSessionEvents] = useState<RewardEvent[]>([]);
  const [sessionLessons, setSessionLessons] = useState<Record<string, number>>({});
  const [progressRev, setProgressRev] = useState(0);
  const [session, setSession] = useState(() => kit.session.snapshot());

  useEffect(() => {
    const timer = window.setInterval(() => {
      const snap = kit.session.snapshot();
      setSession(snap);
      if (snap.phase !== "done") return;
      setLocalPane((current) => (current.kind === "play" || current.kind === "party" ? current : { kind: "party" }));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [kit]);

  void progressRev;
  const activePlayer = kit.progress.active();
  const activeMode: ExperienceMode =
    experienceMode ?? activePlayer?.experienceMode ?? (getThemeById(theme).category === "kids" ? "kids" : "adult");
  const name = profile.activeName() || activePlayer?.name || "";
  const streak = kit.progress.streak();
  const roadmap = buildRoadmapModel({
    catalog: kit.catalog,
    cards: kit.progress.cards(),
    lessonProgress: activePlayer?.lessons ?? {},
    profileName: name,
    experienceMode: activeMode,
    streak,
    practiceDays: activePlayer?.practiceDays ?? [],
    ownedStickers: kit.progress.stickers(),
  });

  function openLesson(lessonId: string) {
    if (kit.session.snapshot().phase === "done") {
      setLocalPane({ kind: "party" });
      return;
    }
    engine.clock.pause();
    if (isLessonControlled) onOpenLesson?.(lessonId);
    else setLocalPane({ kind: "play", lessonId });
  }

  const remember = useCallback((events: RewardEvent[], lessonId: string, stars: number) => {
    setSessionLessons((current) => ({
      ...current,
      [lessonId]: Math.max(current[lessonId] ?? 0, stars),
    }));
    if (events.length) {
      setSessionEvents((current) => {
        const next = [...current];
        for (const ev of events) {
          const dup = next.some(
            (existing) =>
              existing.kind === ev.kind &&
              existing.stickerId === ev.stickerId &&
              existing.lessonId === ev.lessonId &&
              existing.unitId === ev.unitId &&
              existing.message === ev.message,
          );
          if (!dup) next.push(ev);
        }
        return next;
      });
    }
    const lines = rewardLines(events);
    if (!lines.length) return;
    setLoot((current) => {
      const next = [...current];
      for (const line of lines) if (!next.includes(line)) next.push(line);
      return next;
    });
  }, []);

  function rest() {
    if (kit.session.snapshot().phase === "idle") onClose();
    else setLocalPane({ kind: "party" });
  }

  return (
    <div className="learn-screen" data-screen="learn">
      {pane.kind === "play" ? (
        <PlayLessonWaitMode
          kit={kit}
          lessonId={pane.lessonId}
          engine={engine}
          colors={colors}
          colored={colored}
          initialEnabledPieces={initialEnabledPieces}
          initialMetronome={initialMetronome}
          noteStyle={noteStyle}
          onNoteStyle={onNoteStyle}
          useUniversalStickingNotation={useUniversalStickingNotation}
          leftHanded={leftHanded}
          experienceMode={activeMode}
          theme={theme}
          mascotChoice={mascotChoice ?? activePlayer?.mascotId ?? "random"}
          onBack={() => (isLessonControlled ? onCloseLesson?.() : setLocalPane({ kind: "roadmap" }))}
          onEditInStudio={onEditInStudio}
          onOpenLesson={openLesson}
          onSaved={(events, message, lessonId, stars) => {
            remember(events, lessonId, stars);
            setProgressRev((n) => n + 1);
            toast.show(message);
          }}
        />
      ) : null}
      {pane.kind === "party" ? (
        <Party
          lines={loot}
          events={sessionEvents}
          unitsCatalog={kit.catalog.units}
          theme={theme}
          profileName={name}
          mascotChoice={mascotChoice ?? activePlayer?.mascotId ?? "random"}
          streak={roadmap.stats.streakDays}
          completedLessons={Object.keys(sessionLessons).length}
          threeStarLessons={Object.values(sessionLessons).filter((s) => s >= 3).length}
          onClose={onClose}
        />
      ) : null}
      {pane.kind === "roadmap" ? (
        activeMode === "kids" ? (
          <KidsRoadmapView
            model={roadmap}
            theme={theme}
            tab={kidsTab}
            session={session}
            onTab={setKidsTab}
            onPlay={openLesson}
            onFinalBoss={onFinalBoss}
            extraStageUnlocked={extraStageUnlocked}
            onExtraStage={onExtraStage}
            onClose={onClose}
            onRest={rest}
            accessory={accessory}
          />
        ) : (
          <AdultRoadmapView
            model={roadmap}
            theme={theme}
            tab={adultTab}
            session={session}
            engine={engine}
            onTab={setAdultTab}
            onTheme={onTheme}
            onPlay={openLesson}
            onFinalBoss={onFinalBoss}
            extraStageUnlocked={extraStageUnlocked}
            onExtraStage={onExtraStage}
            onClose={onClose}
          />
        )
      ) : null}
      <ToastMessage message={toast.message} theme={theme} onDismiss={toast.dismiss} />
    </div>
  );
}

/**
 * Unified Wait Mode ("Treinar") host for Learn lessons.
 * Reuses the exact same WaitModeScreen used by Songs and Drills so every adjustment applies everywhere.
 */
function PlayLessonWaitMode({
  kit,
  lessonId,
  engine,
  colors,
  colored,
  initialEnabledPieces,
  initialMetronome,
  noteStyle,
  onNoteStyle,
  useUniversalStickingNotation,
  leftHanded,
  experienceMode,
  theme,
  mascotChoice,
  onBack,
  onEditInStudio,
  onOpenLesson,
  onSaved,
}: {
  kit: LearnKit;
  lessonId: string;
  engine: GameEngine;
  colors: PieceColors;
  colored: boolean;
  initialEnabledPieces: readonly PieceId[];
  initialMetronome: boolean;
  noteStyle: NoteStyle;
  onNoteStyle: (next: NoteStyle) => void;
  useUniversalStickingNotation: boolean;
  leftHanded: boolean;
  experienceMode: ExperienceMode;
  theme: ThemeId;
  mascotChoice?: MascotChoice;
  onBack: () => void;
  onEditInStudio?: (passage: import("../../engine/waitPassage").WaitPassage) => void;
  onOpenLesson: (nextLessonId: string) => void;
  onSaved: (events: RewardEvent[], message: string, lessonId: string, stars: number) => void;
}) {
  const lesson = lessonById(kit.catalog, lessonId);
  void initialEnabledPieces;
  const passage = useMemo(
    () => (lesson ? lessonToWaitPassage(lesson, lesson.bpmTarget) : null),
    [lesson],
  );
  const tempoGoal = useMemo(
    () =>
      lesson
        ? {
            minBpm: lesson.bpmMin,
            targetBpm: lesson.bpmTarget,
            requireTargetToAdvance: true,
          }
        : undefined,
    [lesson],
  );
  const targetCycles = lesson ? resolveTargetLaps(lesson, experienceMode) : 6;
  const [lastFeedback, setLastFeedback] = useState<{
    lessonId: string;
    feedback: WaitResultConsistencyFeedback;
    nextLessonId: string | null;
  } | null>(null);

  const activeFeedback = lastFeedback && lastFeedback.lessonId === lessonId ? lastFeedback : null;

  const handleChallengeComplete = useCallback(
    (result: WaitChallengeProgress, bpm: number) => {
      if (!lesson) return;
      if (kit.session.snapshot().phase === "idle") kit.session.start();
      if (!canAdvanceRoadmapAtBpm(bpm, tempoGoal)) {
        setLastFeedback(null);
        onSaved(
          [],
          `Treino a ${bpm} BPM concluído! Alcance ${lesson.bpmTarget} BPM para avançar na trilha.`,
          lesson.id,
          0,
        );
        return;
      }
      const summary = waitPassToSessionSummary(result);
      const saved = kit.progress.record(lesson.id, summary, bpm);
      if (!saved.ok) return;

      const idx = kit.catalog.lessons.findIndex((item) => item.id === lesson.id);
      const candidateNext = idx >= 0 ? kit.catalog.lessons[idx + 1] ?? null : null;
      const nextLesson =
        candidateNext && kit.progress.unlocked(candidateNext.id) ? candidateNext : null;

      setLastFeedback({
        lessonId: lesson.id,
        feedback: {
          before: saved.previousConsistency,
          after: saved.consistency,
          isPerfectSession: saved.review.platinum,
          nextLessonTitle: nextLesson?.title ?? null,
        },
        nextLessonId: nextLesson?.id ?? null,
      });

      const badge = saved.consistency.isSharp
        ? "★ AFIADO!"
        : saved.review.platinum
          ? "★ SESSÃO PERFEITA!"
          : "★".repeat(saved.review.stars) + "☆".repeat(3 - saved.review.stars);
      const rewards = rewardLines(saved.events);
      const suffix = rewards.length > 0 ? ` • ${rewards[0]}` : "";
      onSaved(
        saved.events,
        `${badge} ${saved.review.accuracy}% • ${bpm} BPM${suffix}`,
        lesson.id,
        saved.review.stars,
      );
    },
    [kit, lesson, onSaved, tempoGoal],
  );

  if (!lesson || !passage) return null;

  return (
    <WaitModeScreen
      key={`${lesson.id}-${experienceMode}`}
      passage={passage}
      engine={engine}
      colors={colors}
      colored={colored}
      initialEnabledPieces={lesson.pieces}
      initialMetronome={initialMetronome}
      noteStyle={noteStyle}
      experienceMode={experienceMode}
      theme={theme}
      targetCycles={targetCycles}
      tempoGoal={tempoGoal}
      mascotChoice={mascotChoice}
      backLabel="← Trilha"
      useUniversalStickingNotation={useUniversalStickingNotation}
      leftHanded={leftHanded}
      consistencyFeedback={activeFeedback?.feedback ?? null}
      onNextLesson={
        activeFeedback?.nextLessonId
          ? () => onOpenLesson(activeFeedback.nextLessonId!)
          : undefined
      }
      onChallengeComplete={handleChallengeComplete}
      onNoteStyle={onNoteStyle}
      onBack={onBack}
      onEditInStudio={onEditInStudio && passage ? () => onEditInStudio(passage) : undefined}
    />
  );
}
