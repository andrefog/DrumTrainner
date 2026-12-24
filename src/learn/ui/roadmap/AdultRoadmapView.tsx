import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { GameEngine } from "../../../engine/GameEngine";
import { PIECES } from "../../../pieces/mapping";
import { getAllThemes, getThemeById, type ThemeId } from "../../../theme/themes";
import { FinalBossCard } from "../../../ui/FinalBossCard";
import { PlatinumStar } from "../../../ui/PlatinumStar";
import { COPY } from "../../copy";
import type { SessionSnapshot } from "../../session";
import { DrumNotationStaff } from "./DrumNotationStaff";
import {
  ActivityIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  AwardIcon,
  BarChartIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  CloseIcon,
  FlameIcon,
  LayersIcon,
  LockIcon,
  PlayIcon,
  ShieldCheckIcon,
  StopSquareIcon,
  TargetIcon,
  TrendingUpIcon,
  VolumeIcon,
} from "./RoadmapIcons";
import {
  buildCubicBezierSegment,
  shortPieceLabel,
  type RoadmapCheckpointNode,
  type RoadmapEmblemKind,
  type RoadmapLessonNode,
  type RoadmapModel,
} from "./roadmapModel";
import { useHorizontalBoard } from "./useHorizontalBoard";
import { usePatternAudition } from "./usePatternAudition";
import "./roadmap-adult.css";

export type AdultRoadmapTab = "path" | "achievements" | "stats";

type ModuleVisualTone = {
  accent: string;
  tintDark: string;
  tintLight: string;
};

const MODULE_TONES: readonly ModuleVisualTone[] = [
  { accent: "#EF4444", tintDark: "rgba(239, 68, 68, 0.085)", tintLight: "rgba(239, 68, 68, 0.045)" },
  { accent: "#F97316", tintDark: "rgba(249, 115, 22, 0.085)", tintLight: "rgba(249, 115, 22, 0.045)" },
  { accent: "#EAB308", tintDark: "rgba(234, 179, 8, 0.085)", tintLight: "rgba(234, 179, 8, 0.05)" },
  { accent: "#8B5CF6", tintDark: "rgba(139, 92, 246, 0.085)", tintLight: "rgba(139, 92, 246, 0.05)" },
  { accent: "#14B8A6", tintDark: "rgba(20, 184, 166, 0.085)", tintLight: "rgba(20, 184, 166, 0.05)" },
  { accent: "#38BDF8", tintDark: "rgba(56, 189, 248, 0.085)", tintLight: "rgba(56, 189, 248, 0.05)" },
  { accent: "#F43F5E", tintDark: "rgba(244, 63, 94, 0.085)", tintLight: "rgba(244, 63, 94, 0.05)" },
  { accent: "#84CC16", tintDark: "rgba(132, 204, 22, 0.085)", tintLight: "rgba(132, 204, 22, 0.05)" },
  { accent: "#A855F7", tintDark: "rgba(168, 85, 247, 0.085)", tintLight: "rgba(168, 85, 247, 0.05)" },
];

export function AdultRoadmapView({
  model,
  theme,
  tab,
  session,
  engine,
  onTab,
  onTheme,
  onPlay,
  onFinalBoss,
  extraStageUnlocked = false,
  onExtraStage,
  onClose,
}: {
  model: RoadmapModel;
  theme: ThemeId;
  tab: AdultRoadmapTab;
  session: SessionSnapshot;
  engine: Pick<GameEngine, "clock" | "synth">;
  onTab: (tab: AdultRoadmapTab) => void;
  onTheme?: (next: ThemeId) => void;
  onPlay: (lessonId: string) => void;
  onFinalBoss?: () => void;
  extraStageUnlocked?: boolean;
  onExtraStage?: () => void;
  onClose: () => void;
}) {
  const isDark = getThemeById(theme).colorScheme === "dark";
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);
  const [pathFilter, setPathFilter] = useState<"all" | "pegada">("all");
  const [toast, setToast] = useState<string>("");
  const toastTimerRef = useRef<number | null>(null);

  const {
    isPlaying: isAuditioning,
    activeStep: auditionStep,
    error: auditionError,
    start: startAudition,
    stop: stopAudition,
  } = usePatternAudition(engine);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast("");
      toastTimerRef.current = null;
    }, 3000);
  }, []);

  useEffect(
    () => () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    },
    [],
  );

  const selectedLesson = useMemo(
    () => (selectedLessonId ? model.lessons.find((l) => l.id === selectedLessonId) ?? null : null),
    [model.lessons, selectedLessonId],
  );

  // Stop audition whenever drawer closes or lesson selection changes
  useEffect(() => {
    stopAudition();
  }, [selectedLessonId, stopAudition]);

  // Escape closes inspector drawer
  useEffect(() => {
    if (!selectedLessonId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelectedLessonId(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedLessonId]);

  const activeItem = model.boardItems[model.activeBoardIndex] ?? model.boardItems[0] ?? null;
  const board = useHorizontalBoard({
    enabled: tab === "path",
    initialFocusX: activeItem?.adultX ?? null,
    viewportAnchorRatio: 0.34,
  });

  const handleLessonSelect = (lesson: RoadmapLessonNode) => {
    if (board.wasDragged()) return;
    if (!lesson.unlocked) {
      showToast("Conclua as lições anteriores para desbloquear este módulo.");
      return;
    }
    setSelectedLessonId(lesson.id);
  };

  const handleCheckpointSelect = (checkpoint: RoadmapCheckpointNode) => {
    if (board.wasDragged()) return;
    if (!checkpoint.unlocked) {
      showToast(`Conclua o módulo anterior para liberar ${checkpoint.adultTitle}.`);
      return;
    }
    if (checkpoint.completed) {
      showToast(`${checkpoint.adultTitle} concluído com sucesso.`);
      return;
    }
    if (checkpoint.targetLessonId) {
      const target = model.lessons.find((l) => l.id === checkpoint.targetLessonId);
      if (target?.unlocked) {
        setSelectedLessonId(target.id);
        return;
      }
    }
    showToast(`Finalize todas as lições do módulo para concluir ${checkpoint.code}.`);
  };

  const handleStartSelected = () => {
    if (!selectedLesson) return;
    stopAudition();
    const id = selectedLesson.id;
    setSelectedLessonId(null);
    onPlay(id);
  };

  const rulerMarks = useMemo(() => {
    const count = Math.ceil(model.adultStageWidth / 100);
    return Array.from({ length: count }, (_, idx) => idx);
  }, [model.adultStageWidth]);

  const unlockedAchievements = model.achievements.filter((a) => a.unlocked).length;
  const elapsedMin = Math.floor(session.elapsedSec / 60);
  const limitMin = Math.max(1, Math.round(session.minutes));
  const sessionPct = Math.min(100, Math.round((session.elapsedSec / Math.max(1, session.limitSec)) * 100));

  return (
    <div
      className={`adult-rm ${isDark ? "is-dark" : "is-light"}`}
      data-roadmap="adult"
      data-studio-theme={isDark ? "dark" : "light"}
      data-tab={tab}
    >
      {/* 1. Studio Header Bar */}
      <header className="adult-rm-header">
        <div className="adult-rm-header-left">
          <button type="button" className="adult-rm-btn-subtle icon-action-btn" aria-label={COPY.trail.close} title={COPY.trail.close} onClick={onClose}>
            <ArrowLeftIcon size={18} />
          </button>

          <span className="adult-rm-divider" aria-hidden="true" />

          <div className="adult-rm-monogram" aria-hidden="true">
            {model.profileInitials}
          </div>

          <div className="adult-rm-identity">
            <div className="adult-rm-name-row">
              <h1 className="adult-rm-name">{model.profileName || "Baterista"}</h1>
              <span className="adult-rm-level-badge">
                Nível {model.stats.levelNumber} • {model.stats.levelLabel}
              </span>
            </div>
            <div className="adult-rm-meta-row">
              <span className="adult-rm-streak-inline" aria-label={COPY.debug.streak(model.stats.streakDays)}>
                <FlameIcon size={12} />
                {COPY.trail.days(model.stats.streakDays)}
              </span>
              <span className="adult-rm-dot">•</span>
              <span>Trilha de Estudo</span>
            </div>
          </div>
        </div>

        <nav className="adult-rm-tabs" aria-label="Navegação da trilha">
          {(
            [
              ["path", "Trilha", LayersIcon],
              ["achievements", "Conquistas", AwardIcon],
              ["stats", "Estatísticas", BarChartIcon],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              aria-pressed={tab === id}
              className={`adult-rm-tab${tab === id ? " is-active" : ""}`}
              onClick={() => onTab(id)}
            >
              <Icon size={14} />
              <span className="adult-rm-hide-xs">{label}</span>
            </button>
          ))}
        </nav>

        <div className="adult-rm-header-right">
          <div className="adult-rm-progress-readout">
            <strong>
              {model.stats.completedLessons}/{model.stats.totalLessons} Lições
            </strong>
            <span className="adult-rm-dot">•</span>
            <span className="adult-rm-acc-ok">
              {model.stats.totalAttempts > 0 ? `${model.stats.avgAccuracy}% precisão` : "Sem registros"}
            </span>
          </div>

          {onTheme ? (
            <div className="adult-rm-theme-switch" role="group" aria-label="Tema visual">
              {getAllThemes().map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={theme === item.id}
                  title={item.label}
                  className={`adult-rm-theme-btn${theme === item.id ? " is-active" : ""}`}
                  onClick={() => onTheme(item.id)}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: "999px",
                      background: item.previewSwatches[0],
                      border: "1px solid rgba(148,163,184,0.5)",
                      flexShrink: 0,
                    }}
                  />
                  <span className="adult-rm-hide-md">{item.label}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </header>

      {/* 2. Main Tab Body */}
      {tab === "path" ? (
        <main className="adult-rm-main">
          {/* Quick-Jump Module Strip */}
          <div className="adult-rm-modulebar">
            <div className="adult-rm-module-pills">
              <button
                type="button"
                className={`adult-rm-mod-pill${pathFilter === "all" ? " is-active" : ""}`}
                aria-pressed={pathFilter === "all"}
                onClick={() => setPathFilter("all")}
              >
                <span>{COPY.trail.allLessons}</span>
              </button>
              <button
                type="button"
                className={`adult-rm-mod-pill${pathFilter === "pegada" ? " is-active" : ""}`}
                aria-pressed={pathFilter === "pegada"}
                onClick={() => setPathFilter("pegada")}
              >
                <span>{COPY.trail.pegadasOnly}</span>
              </button>
              {model.chapters.map((chapter, idx) => {
                const tone = MODULE_TONES[idx % MODULE_TONES.length];
                return (
                  <button
                    key={chapter.id}
                    type="button"
                    className="adult-rm-mod-pill"
                    onClick={() => board.scrollToX(chapter.lessons[0]?.adultX ?? chapter.adultXStart + 200)}
                  >
                    <span className="adult-rm-mod-dot" style={{ backgroundColor: tone.accent }} />
                    <span>{chapter.pillLabel}</span>
                    <span className="adult-rm-mod-count">
                      {chapter.completedCount}/{chapter.totalCount}
                    </span>
                  </button>
                );
              })}
              {onFinalBoss ? (
                <button
                  type="button"
                  className="adult-rm-mod-pill"
                  style={{ borderColor: "#F59E0B" }}
                  onClick={() => board.scrollToX(model.adultStageWidth + 180)}
                >
                  <span className="adult-rm-mod-dot" style={{ backgroundColor: "#EF4444" }} />
                  <span>👑 FINAL BOSS</span>
                </button>
              ) : null}
              {extraStageUnlocked && onExtraStage ? (
                <button
                  type="button"
                  className="adult-rm-mod-pill"
                  style={{ borderColor: "#22D3EE" }}
                  onClick={() => board.scrollToX(model.adultStageWidth + 540)}
                >
                  <span className="adult-rm-mod-dot" style={{ backgroundColor: "#8B5CF6" }} />
                  <span>⚡ EXTRA STAGE</span>
                </button>
              ) : null}
            </div>

            <div className="adult-rm-nav-controls">
              <span className="adult-rm-nav-hint">Role ou arraste para navegar</span>
              <button
                type="button"
                className="adult-rm-icon-btn"
                aria-label="Rolar para a esquerda"
                onClick={() => board.scrollBy(-480)}
              >
                <ChevronLeftIcon size={16} />
              </button>
              <button
                type="button"
                className="adult-rm-icon-btn"
                aria-label="Rolar para a direita"
                onClick={() => board.scrollBy(480)}
              >
                <ChevronRightIcon size={16} />
              </button>
            </div>
          </div>

          {/* Horizontal Technical Canvas */}
          <div
            ref={board.containerRef}
            {...board.pointerHandlers}
            className={`adult-rm-viewport${board.isDragging ? " is-dragging" : ""}`}
          >
            <div
              className="adult-rm-stage"
              style={{
                width:
                  model.adultStageWidth +
                  (onFinalBoss ? 390 : 0) +
                  (extraStageUnlocked && onExtraStage ? 360 : 0),
              }}
            >
              {/* Top Measure / Reference Ruler */}
              <div className="adult-rm-ruler" aria-hidden="true">
                {rulerMarks.map((i) => (
                  <div key={i} className="adult-rm-ruler-tick" style={{ left: i * 100 }}>
                    <span className="adult-rm-ruler-label">
                      {i % 2 === 0 ? `COMP ${String(i + 1).padStart(2, "0")}` : `${60 + (i % 6) * 8} BPM`}
                    </span>
                    <div className={`adult-rm-ruler-line${i % 2 === 0 ? " is-major" : ""}`} />
                  </div>
                ))}
              </div>

              {/* Horizontal Module Zones */}
              {model.chapters.map((chapter, idx) => {
                const tone = MODULE_TONES[idx % MODULE_TONES.length];
                return (
                  <section
                    key={chapter.id}
                    className="adult-rm-zone"
                    data-unit={chapter.id}
                    data-unlocked={chapter.unlocked ? "1" : "0"}
                    style={{
                      left: chapter.adultXStart,
                      width: chapter.adultXEnd - chapter.adultXStart,
                      background: `linear-gradient(180deg, ${isDark ? tone.tintDark : tone.tintLight} 0%, transparent 48%)`,
                    }}
                  >
                    <div className="adult-rm-zone-head">
                      <span className="adult-rm-zone-code" style={{ backgroundColor: tone.accent }}>
                        MOD {chapter.code}
                      </span>
                      <div>
                        <div className="adult-rm-zone-title-row">
                          <h2>
                            Módulo {chapter.code}: {chapter.title}
                          </h2>
                          <span className="adult-rm-zone-count">
                            {chapter.completedCount}/{chapter.totalCount}
                          </span>
                        </div>
                        <p>{chapter.description}</p>
                      </div>
                    </div>
                  </section>
                );
              })}

              {/* SVG Cubic Bezier Connectors */}
              <svg
                width={model.adultStageWidth}
                height={model.adultStageHeight}
                viewBox={`0 0 ${model.adultStageWidth} ${model.adultStageHeight}`}
                className="adult-rm-edges-svg"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <defs>
                  {MODULE_TONES.map((_, idx) => (
                    <filter key={idx} id={`studio-glow-${idx}`} x="-30%" y="-30%" width="160%" height="160%">
                      <feGaussianBlur stdDeviation="3" result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>
                  ))}
                </defs>

                {model.boardItems.slice(0, -1).map((fromItem, idx) => {
                  const toItem = model.boardItems[idx + 1];
                  const toneIdx = fromItem.unitIndex % MODULE_TONES.length;
                  const tone = MODULE_TONES[toneIdx];
                  const d = buildCubicBezierSegment(
                    { x: fromItem.adultX, y: fromItem.adultY },
                    { x: toItem.adultX, y: toItem.adultY },
                  );
                  const fromDone = fromItem.kind === "lesson" ? fromItem.passed : fromItem.completed;
                  const toDone = toItem.kind === "lesson" ? toItem.passed : toItem.completed;
                  const incomingActive = fromDone && !toDone;

                  if (fromDone && toDone) {
                    return (
                      <path
                        key={`${fromItem.id}-${toItem.id}`}
                        d={d}
                        fill="none"
                        stroke={tone.accent}
                        strokeWidth="2.8"
                        filter={isDark ? `url(#studio-glow-${toneIdx})` : undefined}
                      />
                    );
                  }
                  if (incomingActive) {
                    return (
                      <path
                        key={`${fromItem.id}-${toItem.id}`}
                        d={d}
                        fill="none"
                        stroke="#38BDF8"
                        strokeWidth="2.5"
                        strokeDasharray="6 6"
                        className="adult-rm-edge-active"
                      />
                    );
                  }
                  return (
                    <path
                      key={`${fromItem.id}-${toItem.id}`}
                      d={d}
                      fill="none"
                      stroke={isDark ? "rgba(148,163,184,0.22)" : "rgba(15,23,42,0.16)"}
                      strokeWidth="1.5"
                      strokeDasharray="4 5"
                    />
                  );
                })}
              </svg>

              {/* Lesson Cards & Checkpoint Diamonds */}
              {model.boardItems.map((item, idx) => {
                const tone = MODULE_TONES[item.unitIndex % MODULE_TONES.length];

                if (item.kind === "checkpoint") {
                  const cpColor = item.code === "CERT" ? "#38BDF8" : "#8B5CF6";
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`adult-rm-cp-btn is-${item.status}`}
                      data-checkpoint={item.id}
                      data-status={item.status}
                      style={{
                        left: item.adultX,
                        top: `${(item.adultY / model.adultStageHeight) * 100}%`,
                      }}
                      onClick={() => handleCheckpointSelect(item)}
                    >
                      <div
                        className="adult-rm-diamond"
                        style={{
                          borderColor: item.completed || item.unlocked ? cpColor : undefined,
                          backgroundColor: item.completed ? cpColor : undefined,
                          boxShadow:
                            item.status === "available" && isDark ? `0 0 24px -4px ${cpColor}` : undefined,
                        }}
                      >
                        <div className="adult-rm-diamond-inner">
                          {item.completed ? (
                            <ShieldCheckIcon size={22} className="adult-rm-cp-icon-done" />
                          ) : item.unlocked ? (
                            <AwardIcon size={22} className="adult-rm-cp-icon-open" />
                          ) : (
                            <LockIcon size={18} className="adult-rm-cp-icon-lock" />
                          )}
                          <span className="adult-rm-cp-code">{item.code}</span>
                        </div>
                      </div>

                      <div className="adult-rm-cp-label">
                        <div className="adult-rm-cp-title">{item.adultTitle}</div>
                        <div className="adult-rm-cp-meta">
                          {item.completed
                            ? "Concluído"
                            : item.unlocked
                            ? "Módulo em progresso"
                            : "Bloqueado"}
                        </div>
                      </div>
                    </button>
                  );
                }

                const isCurrent = idx === model.activeBoardIndex && !item.passed;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`adult-rm-lesson-btn${item.unlocked ? " is-open" : " is-locked"}${
                      isCurrent ? " is-current" : ""
                    }${item.passed ? " is-done" : ""}${
                      pathFilter === "pegada" && !item.pegada ? " is-dimmed" : ""
                    }${item.pegada ? " is-pegada" : ""}`}
                    data-lesson={item.id}
                    data-unlocked={item.unlocked ? "1" : "0"}
                    data-earned={item.passed ? "1" : "0"}
                    style={{
                      left: item.adultX,
                      top: `${(item.adultY / model.adultStageHeight) * 100}%`,
                      borderColor: isCurrent ? "#38BDF8" : item.passed ? `${tone.accent}88` : undefined,
                    }}
                    onClick={() => handleLessonSelect(item)}
                  >
                    <div className="adult-rm-card-top">
                      <div className="adult-rm-card-code-group">
                        <span className="adult-rm-card-code" style={{ color: tone.accent }}>
                          {item.code}
                        </span>
                        <span
                          className={`adult-rm-card-pill${
                            item.passed ? " is-done" : isCurrent ? " is-current" : " is-locked"
                          }`}
                        >
                          {item.passed ? "Concluída" : isCurrent ? "Atual" : "Bloqueada"}
                        </span>
                      </div>
                      <span className="adult-rm-card-bpm">{item.bpmTarget} BPM</span>
                    </div>

                    <h3 className="adult-rm-card-title">{item.title}</h3>
                    {item.pegada ? <span className="adult-rm-pegada-badge">{COPY.trail.pegada}</span> : null}
                    <p className="adult-rm-card-focus">{item.description}</p>

                    <div className="adult-rm-card-staff">
                      <DrumNotationStaff
                        pattern={item.pattern}
                        stepsPerBar={item.stepsPerBar}
                        isDark={isDark}
                      />
                    </div>

                    <div className="adult-rm-card-foot">
                      <div className="adult-rm-voice-tags">
                        {item.pieces.map((pieceId) => {
                          const color = PIECES[pieceId]?.color ?? "#38BDF8";
                          return (
                            <span
                              key={pieceId}
                              className="adult-rm-voice-tag"
                              style={{ backgroundColor: `${color}22`, color }}
                            >
                              <span className="adult-rm-voice-dot" style={{ backgroundColor: color }} />
                              {shortPieceLabel(pieceId)}
                            </span>
                          );
                        })}
                      </div>

                      <div className="adult-rm-card-status">
                        {item.sharp ? (
                          <span
                            className="adult-rm-acc-ok is-platinum"
                            title={`Afiado — média ${item.consistency.consistencyAvgPercent}%`}
                          >
                            <PlatinumStar size={18} label="Afiado — Maestria comprovada" />
                            Afiado
                          </span>
                        ) : item.passed ? (
                          <span className="adult-rm-card-stars" aria-label={`${item.stars} de 3 estrelas`}>
                            {[1, 2, 3].map((n) => (
                              <span key={n} className={n <= item.stars ? "is-lit" : ""}>
                                ★
                              </span>
                            ))}
                          </span>
                        ) : item.unlocked ? (
                          <span className="adult-rm-open-tag">
                            <PlayIcon size={11} />
                            Abrir
                          </span>
                        ) : (
                          <LockIcon size={13} className="adult-rm-muted-icon" />
                        )}
                      </div>
                    </div>

                    {item.consistency.completedRunsCount > 0 ? (
                      <div
                        className={`adult-rm-card-consistency is-status-${item.consistency.status}`}
                        data-consistency-status={item.consistency.status}
                      >
                        <div className="adult-rm-card-consistency-row">
                          <span className="adult-rm-card-consistency-label">
                            {item.consistency.cardPillLabel}
                          </span>
                          {item.sharp ? (
                            <span className="adult-rm-card-stars is-mini" aria-label={`${item.stars} de 3 estrelas`}>
                              {"★".repeat(item.stars)}
                            </span>
                          ) : null}
                        </div>
                        <div className="adult-rm-card-consistency-track" aria-hidden="true">
                          <div
                            className="adult-rm-card-consistency-fill"
                            style={{ width: `${item.consistency.consistencyAvgPercent}%` }}
                          />
                        </div>
                      </div>
                    ) : null}
                  </button>
                );
              })}

              {onFinalBoss ? (
                <div
                  style={{
                    position: "absolute",
                    left: model.adultStageWidth + 32,
                    top: "52%",
                    transform: "translateY(-50%)",
                    zIndex: 4,
                  }}
                >
                  <FinalBossCard theme={theme} stage="final-boss" variant="roadmap-node" onLaunch={onFinalBoss} />
                </div>
              ) : null}
              {extraStageUnlocked && onExtraStage ? (
                <div
                  style={{
                    position: "absolute",
                    left: model.adultStageWidth + 382,
                    top: "52%",
                    transform: "translateY(-50%)",
                    zIndex: 4,
                  }}
                >
                  <FinalBossCard theme={theme} stage="extra-stage" variant="roadmap-node" onLaunch={onExtraStage} />
                </div>
              ) : null}
            </div>
          </div>

          {/* Bottom Compact Studio HUD */}
          <footer className="adult-rm-footer">
            <div className="adult-rm-session-hud">
              <div className="adult-rm-session-icon">
                <ClockIcon size={16} />
              </div>
              <div>
                <div className="adult-rm-session-row">
                  <span>Sessão Atual</span>
                  <span className="adult-rm-acc-ok">
                    {elapsedMin} / {limitMin} min
                  </span>
                </div>
                <div className="adult-rm-session-track">
                  <div className="adult-rm-session-fill" style={{ width: `${sessionPct}%` }} />
                </div>
              </div>
            </div>

            {model.nextLesson ? (
              <div className="adult-rm-next-hud">
                <div className="adult-rm-next-meta">
                  <span className="adult-rm-next-kicker">
                    {model.activeLessonId ? "Próximo Desafio" : "Trilha Concluída"}
                  </span>
                  <div className="adult-rm-next-name">
                    {model.nextLesson.code} • {model.nextLesson.title}{" "}
                    <span className="adult-rm-muted-mono">({model.nextLesson.bpmTarget} BPM)</span>
                  </div>
                </div>
                <button
                  type="button"
                  className="adult-rm-primary-cta"
                  onClick={() => {
                    if (!model.nextLesson) return;
                    board.scrollToX(model.nextLesson.adultX);
                    setSelectedLessonId(model.nextLesson.id);
                  }}
                >
                  <span>Abrir Lição</span>
                  <ArrowRightIcon size={14} />
                </button>
              </div>
            ) : null}
          </footer>
        </main>
      ) : tab === "achievements" ? (
        <main className="adult-rm-subpage">
          <div className="adult-rm-subpage-inner">
            <div className="adult-rm-subhead">
              <div>
                <h2>Conquistas de Estúdio</h2>
                <p>Marcos técnicos desbloqueados conforme sua evolução real na Trilha de Estudo.</p>
              </div>
              <div className="adult-rm-subbadge">
                {unlockedAchievements} / {model.achievements.length} desbloqueadas
              </div>
            </div>

            <div className="adult-rm-ach-grid">
              {model.achievements.map((ach) => {
                const pct = ach.max > 0 ? Math.min(100, Math.round((ach.current / ach.max) * 100)) : 0;
                return (
                  <article
                    key={ach.id}
                    className={`adult-rm-ach-card${ach.unlocked ? " is-unlocked" : " is-locked"}`}
                  >
                    <div>
                      <div className="adult-rm-ach-top">
                        <GeometricEmblem kind={ach.emblem} color={ach.accent} unlocked={ach.unlocked} isDark={isDark} />
                        <span className={`adult-rm-ach-pill${ach.unlocked ? " is-unlocked" : ""}`}>
                          {ach.unlocked ? "Desbloqueada" : "Em progresso"}
                        </span>
                      </div>
                      <h3>{ach.title}</h3>
                      <p>{ach.condition}</p>
                    </div>

                    <div className="adult-rm-ach-progress">
                      <div className="adult-rm-ach-row">
                        <span className={ach.unlocked ? "adult-rm-acc-ok" : "adult-rm-muted"}>
                          {ach.earnedLabel ?? "Progresso"}
                        </span>
                        <span className="adult-rm-muted-mono">
                          {ach.current}/{ach.max} ({pct}%)
                        </span>
                      </div>
                      <div className="adult-rm-bar-track">
                        <div
                          className="adult-rm-bar-fill"
                          style={{ width: `${pct}%`, backgroundColor: ach.unlocked ? "#10B981" : ach.accent }}
                        />
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </main>
      ) : (
        <main className="adult-rm-subpage">
          <div className="adult-rm-subpage-inner adult-rm-stats-stack">
            <div className="adult-rm-subhead">
              <div>
                <h2>Estatísticas de Prática</h2>
                <p>Desempenho técnico real, consistência semanal e progresso por peça.</p>
              </div>
            </div>

            {/* 4 KPI Cards */}
            <div className="adult-rm-kpi-grid">
              <div className="adult-rm-kpi-card">
                <div className="adult-rm-kpi-top">
                  <span>Precisão Média</span>
                  <TargetIcon size={16} className="adult-rm-kpi-emerald" />
                </div>
                <div className="adult-rm-kpi-val">
                  {model.stats.totalAttempts > 0 ? `${model.stats.avgAccuracy}%` : "—"}
                </div>
              </div>
              <div className="adult-rm-kpi-card">
                <div className="adult-rm-kpi-top">
                  <span>Lições Concluídas</span>
                  <TrendingUpIcon size={16} className="adult-rm-kpi-sky" />
                </div>
                <div className="adult-rm-kpi-val">
                  {model.stats.completedLessons}/{model.stats.totalLessons}
                </div>
              </div>
              <div className="adult-rm-kpi-card">
                <div className="adult-rm-kpi-top">
                  <span>Dias Praticados</span>
                  <ClockIcon size={16} className="adult-rm-kpi-violet" />
                </div>
                <div className="adult-rm-kpi-val">{model.stats.totalPracticeDays}</div>
              </div>
              <div className="adult-rm-kpi-card">
                <div className="adult-rm-kpi-top">
                  <span>Sequência Atual</span>
                  <FlameIcon size={16} className="adult-rm-kpi-orange" />
                </div>
                <div className="adult-rm-kpi-val">{COPY.trail.days(model.stats.streakDays)}</div>
              </div>
            </div>

            {/* Weekly Activity + Voice Mastery */}
            <div className="adult-rm-stats-two">
              <section className="adult-rm-panel">
                <div className="adult-rm-panel-head">
                  <div>
                    <h3>Consistência Semanal</h3>
                    <p>Dias com prática registrada na semana atual (Seg–Dom)</p>
                  </div>
                  <ActivityIcon size={16} className="adult-rm-kpi-sky" />
                </div>

                <div className="adult-rm-week-grid">
                  {model.stats.weeklyActivity.map((day) => (
                    <div key={day.isoDate} className="adult-rm-week-col">
                      <span className="adult-rm-week-flag">{day.practiced ? "OK" : "—"}</span>
                      <div
                        className={`adult-rm-week-bar${day.practiced ? " is-done" : ""}${
                          day.isToday ? " is-today" : ""
                        }`}
                        style={{ height: day.practiced ? "78%" : "14%" }}
                      />
                      <span className={`adult-rm-week-day${day.isToday ? " is-today" : ""}`}>
                        {day.label}
                      </span>
                    </div>
                  ))}
                </div>
              </section>

              <section className="adult-rm-panel">
                <div className="adult-rm-panel-head">
                  <div>
                    <h3>Domínio por Peça</h3>
                    <p>Lições concluídas por elemento do kit</p>
                  </div>
                </div>

                <div className="adult-rm-mastery-list">
                  {model.stats.voiceMastery.map((item) => (
                    <div key={item.pieceId} className="adult-rm-mastery-row">
                      <div className="adult-rm-mastery-top">
                        <span className="adult-rm-mastery-name">
                          <span className="adult-rm-voice-dot" style={{ backgroundColor: item.color }} />
                          {item.label}
                        </span>
                        <span className="adult-rm-muted-mono">
                          {item.completedCount}/{item.totalCount} ({item.pct}%)
                        </span>
                      </div>
                      <div className="adult-rm-bar-track">
                        <div
                          className="adult-rm-bar-fill"
                          style={{ width: `${item.pct}%`, backgroundColor: item.color }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            {/* Real Practiced Lessons Table (or Elegant Empty State) */}
            <section className="adult-rm-table-card">
              <div className="adult-rm-table-head">
                <h3>Histórico por Lição</h3>
                <span className="adult-rm-muted-mono">
                  {model.stats.totalAttempts}{" "}
                  {model.stats.totalAttempts === 1 ? "tentativa" : "tentativas"} registradas
                </span>
              </div>

              {model.stats.practicedRows.length === 0 ? (
                <div className="adult-rm-empty-state">
                  <p>Nenhuma tentativa registrada ainda.</p>
                  <span>Inicie sua primeira lição na aba Trilha para acompanhar precisão, BPM e aprovações.</span>
                </div>
              ) : (
                <div className="adult-rm-table-wrap">
                  <table className="adult-rm-table">
                    <thead>
                      <tr>
                        <th>Lição</th>
                        <th>Melhor BPM</th>
                        <th>Precisão</th>
                        <th>Tentativas</th>
                        <th className="is-right">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {model.stats.practicedRows.map((row) => (
                        <tr key={row.lessonId}>
                          <td>
                            <span className="adult-rm-muted-mono">{row.code}</span>{" "}
                            <strong>{row.title}</strong>
                          </td>
                          <td className="adult-rm-muted-mono">
                            {row.bestBpm > 0 ? `${row.bestBpm} BPM` : `${row.lastBpm} BPM`}
                          </td>
                          <td className="adult-rm-mono-bold">
                            {row.completedRunsCount > 0
                              ? `${row.consistencyAvgPercent}% (${row.completedRunsCount}/${row.minRunsForMastery})`
                              : `${row.bestAccuracy}%`}
                          </td>
                          <td className="adult-rm-muted-mono">{row.attempts}</td>
                          <td className="is-right">
                            <span
                              className={`adult-rm-status-tag${
                                row.sharp
                                  ? " is-mastered"
                                  : row.needsReview
                                    ? " is-rusty"
                                    : row.passed
                                      ? " is-passed"
                                      : " is-review"
                              }`}
                            >
                              {row.sharp
                                ? "Afiado"
                                : row.needsReview
                                  ? "Enferrujou — revise!"
                                  : row.passed
                                    ? "Aprovada"
                                    : "Em progresso"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </main>
      )}

      {/* 3. Slide-Over Lesson Inspector Drawer */}
      {selectedLesson ? (
        <div
          className="adult-rm-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Detalhes da lição ${selectedLesson.title}`}
          onClick={() => setSelectedLessonId(null)}
        >
          <aside className="adult-rm-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="adult-rm-drawer-body">
              <div className="adult-rm-drawer-head">
                <div>
                  <div className="adult-rm-drawer-badges">
                    <span
                      className="adult-rm-zone-code"
                      style={{
                        backgroundColor:
                          MODULE_TONES[selectedLesson.unitIndex % MODULE_TONES.length].accent,
                      }}
                    >
                      Módulo {String(selectedLesson.unitIndex + 1).padStart(2, "0")} • {selectedLesson.code}
                    </span>
                    <span className="adult-rm-diff-badge">{selectedLesson.difficulty}</span>
                    {selectedLesson.pegada ? <span className="adult-rm-pegada-badge">{COPY.trail.pegada}</span> : null}
                  </div>
                  <h2 className="adult-rm-drawer-title">{selectedLesson.title}</h2>
                </div>

                <button
                  type="button"
                  className="adult-rm-icon-btn"
                  aria-label="Fechar inspetor"
                  title="Fechar inspetor"
                  onClick={() => setSelectedLessonId(null)}
                >
                  <CloseIcon size={16} />
                </button>
              </div>

              <p className="adult-rm-drawer-desc">{selectedLesson.description}</p>

              {/* Enlarged 5-Line Notation + Live Real Audio Audition */}
              <div className="adult-rm-audition-box">
                <div className="adult-rm-audition-head">
                  <span className="adult-rm-audition-label">
                    <VolumeIcon size={14} />
                    Partitura • {selectedLesson.meterLabel} • {selectedLesson.bpmTarget} BPM
                  </span>

                  <button
                    type="button"
                    disabled={selectedLesson.pattern.length === 0}
                    className={`adult-rm-audition-btn${isAuditioning ? " is-playing" : ""}`}
                    onClick={() =>
                      isAuditioning
                        ? stopAudition()
                        : startAudition(
                            selectedLesson.pattern,
                            selectedLesson.stepsPerBar,
                            selectedLesson.bpmTarget,
                          )
                    }
                  >
                    {isAuditioning ? (
                      <>
                        <StopSquareIcon size={12} />
                        <span>Parar</span>
                      </>
                    ) : (
                      <>
                        <PlayIcon size={12} />
                        <span>Ouvir Padrão</span>
                      </>
                    )}
                  </button>
                </div>

                <DrumNotationStaff
                  pattern={selectedLesson.pattern}
                  stepsPerBar={selectedLesson.stepsPerBar}
                  isDark={isDark}
                  enlarged
                  activeStep={auditionStep}
                />
              </div>

              {/* Technical Specs */}
              <div className="adult-rm-specs-grid">
                <div className="adult-rm-spec-box">
                  <span className="adult-rm-spec-label">BPM Alvo</span>
                  <strong className="adult-rm-spec-val">{selectedLesson.bpmTarget}</strong>
                </div>
                <div className="adult-rm-spec-box">
                  <span className="adult-rm-spec-label">Voltas</span>
                  <strong className="adult-rm-spec-val">{selectedLesson.targetLaps}</strong>
                </div>
                <div className="adult-rm-spec-box">
                  <span className="adult-rm-spec-label">Consistência</span>
                  <strong className="adult-rm-spec-val">
                    {selectedLesson.consistency.completedRunsCount > 0
                      ? `${selectedLesson.consistency.consistencyAvgPercent}%`
                      : "—"}
                  </strong>
                </div>
              </div>

              {/* Real User History Summary for This Lesson */}
              <div className="adult-rm-history-box">
                <div className="adult-rm-history-title">Seu histórico nesta lição</div>
                {selectedLesson.attempts === 0 ? (
                  <p className="adult-rm-history-empty">
                    Ainda não praticada. Meta de {selectedLesson.targetLaps} voltas seguidas (inicia em{" "}
                    {selectedLesson.bpmMin} BPM até {selectedLesson.bpmTarget} BPM).
                  </p>
                ) : (
                  <div className="adult-rm-history-metrics">
                    <span>
                      Sessões: <strong>{selectedLesson.consistency.completedRunsCount}/{selectedLesson.consistency.minRunsForMastery}</strong>
                    </span>
                    <span>
                      Oscilação: <strong>±{Math.round(selectedLesson.consistency.avgJitterMs)}ms</strong>
                    </span>
                    <span>
                      Melhor BPM: <strong>{selectedLesson.bestBpm || selectedLesson.lastBpm}</strong>
                    </span>
                    <span>
                      {selectedLesson.sharp ? (
                        <PlatinumStar size={22} showText text="Afiado" label="Afiado — Maestria comprovada" />
                      ) : selectedLesson.needsReview ? (
                        <strong className="adult-rm-rusty-text">Enferrujou — revise!</strong>
                      ) : (
                        <>
                          Estrelas: <strong>{selectedLesson.stars}/3</strong>
                        </>
                      )}
                    </span>
                  </div>
                )}
              </div>

              {/* Required Pieces */}
              <div className="adult-rm-pieces-section">
                <div className="adult-rm-section-label">Peças Envolvidas</div>
                <div className="adult-rm-pieces-list">
                  {selectedLesson.pieces.map((pieceId) => {
                    const piece = PIECES[pieceId];
                    const color = piece?.color ?? "#38BDF8";
                    return (
                      <span
                        key={pieceId}
                        className="adult-rm-piece-chip"
                        style={{ borderColor: `${color}55`, backgroundColor: `${color}18` }}
                      >
                        <span className="adult-rm-voice-dot" style={{ backgroundColor: color }} />
                        {piece?.label ?? pieceId}
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="adult-rm-drawer-foot">
              <button type="button" className="adult-rm-start-cta" onClick={handleStartSelected}>
                <PlayIcon size={15} />
                <span>{selectedLesson.passed ? "Praticar Novamente" : "Iniciar Lição"}</span>
              </button>
            </div>
          </aside>
        </div>
      ) : null}

      {toast || auditionError ? (
        <div className="adult-rm-toast" role="status" aria-live="polite">
          {toast || auditionError}
        </div>
      ) : null}
    </div>
  );
}

function GeometricEmblem({
  kind,
  color,
  unlocked,
  isDark,
}: {
  kind: RoadmapEmblemKind;
  color: string;
  unlocked: boolean;
  isDark: boolean;
}) {
  const stroke = unlocked ? color : isDark ? "#475569" : "#94A3B8";
  const fill = unlocked ? `${color}22` : "transparent";

  return (
    <svg viewBox="0 0 40 40" width="40" height="40" className="adult-rm-emblem" aria-hidden="true">
      {kind === "hex" ? (
        <polygon points="20,4 34,12 34,28 20,36 6,28 6,12" fill={fill} stroke={stroke} strokeWidth="2" />
      ) : null}
      {kind === "target" ? (
        <>
          <circle cx="20" cy="20" r="15" fill={fill} stroke={stroke} strokeWidth="2" />
          <circle cx="20" cy="20" r="8" fill="none" stroke={stroke} strokeWidth="1.6" />
          <circle cx="20" cy="20" r="2.5" fill={stroke} />
        </>
      ) : null}
      {kind === "shield" ? (
        <path
          d="M20 4 L33 9 V19 C33 27 27 33 20 36 C13 33 7 27 7 19 V9 Z"
          fill={fill}
          stroke={stroke}
          strokeWidth="2"
        />
      ) : null}
      {kind === "wave" ? (
        <>
          <rect x="5" y="5" width="30" height="30" rx="8" fill={fill} stroke={stroke} strokeWidth="2" />
          <path
            d="M11 22 L16 14 L21 26 L25 18 L29 22"
            fill="none"
            stroke={stroke}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : null}
      {kind === "diamond" ? (
        <>
          <polygon points="20,4 36,20 20,36 4,20" fill={fill} stroke={stroke} strokeWidth="2" />
          <polygon points="20,12 28,20 20,28 12,20" fill="none" stroke={stroke} strokeWidth="1.5" />
        </>
      ) : null}
      {kind === "pulse" ? (
        <>
          <circle cx="20" cy="20" r="15" fill={fill} stroke={stroke} strokeWidth="2" />
          <path
            d="M10 20 H15 L18 12 L22 28 L25 20 H30"
            fill="none"
            stroke={stroke}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : null}
    </svg>
  );
}
