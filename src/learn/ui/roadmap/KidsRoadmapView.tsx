import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { COPY } from "../../copy";
import type { SessionSnapshot } from "../../session";
import { DEFAULT_THEME_ID, type ThemeId } from "../../../theme/themes";
import { FinalBossCard } from "../../../ui/FinalBossCard";
import { PlatinumStar } from "../../../ui/PlatinumStar";
import { Badge } from "../Badge";
import { MascotAvatar, type MascotAvatarAssets, type MascotAvatarMood } from "./MascotAvatar";
import {
  ArrowLeftIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  FlameIcon,
  LockIcon,
  MoonIcon,
  PlayIcon,
  StarIcon,
} from "./RoadmapIcons";
import {
  buildSmoothSCurve,
  type RoadmapChapter,
  type RoadmapCheckpointNode,
  type RoadmapLessonNode,
  type RoadmapModel,
  type RoadmapRewardKind,
} from "./roadmapModel";
import { useHorizontalBoard } from "./useHorizontalBoard";
import "./roadmap-kids.css";

export type KidsRoadmapTab = "path" | "medals" | "stickers";

type ChapterBiomeTheme = {
  emoji: string;
  accent: string;
  accentDark: string;
  bgTop: string;
  bgBottom: string;
  hillBack: string;
  hillFront: string;
  borderTint: string;
};

const BIOME_PALETTE: readonly ChapterBiomeTheme[] = [
  {
    emoji: "🥁",
    accent: "#FF6B57",
    accentDark: "#D94632",
    bgTop: "#FFF3F0",
    bgBottom: "#FFE0D6",
    hillBack: "#FFD1C4",
    hillFront: "#FFBEB0",
    borderTint: "#FFB5A5",
  },
  {
    emoji: "🦶",
    accent: "#F59E0B",
    accentDark: "#C67704",
    bgTop: "#FFF9E8",
    bgBottom: "#FFE9B8",
    hillBack: "#FDE09E",
    hillFront: "#FCD37D",
    borderTint: "#F7C563",
  },
  {
    emoji: "✨",
    accent: "#10B981",
    accentDark: "#058A5E",
    bgTop: "#EDFCF5",
    bgBottom: "#CBF7E3",
    hillBack: "#A7F0CF",
    hillFront: "#82E5BA",
    borderTint: "#6EE0B0",
  },
  {
    emoji: "⚡",
    accent: "#8B5CF6",
    accentDark: "#6D28D9",
    bgTop: "#F5F3FF",
    bgBottom: "#E4DCFF",
    hillBack: "#D4C5FF",
    hillFront: "#C4B5FD",
    borderTint: "#A78BFA",
  },
  {
    emoji: "🎵",
    accent: "#14B8A6",
    accentDark: "#0F766E",
    bgTop: "#F0FDFA",
    bgBottom: "#CCFBF1",
    hillBack: "#99F6E4",
    hillFront: "#5EEAD4",
    borderTint: "#2DD4BF",
  },
  {
    emoji: "🌊",
    accent: "#0EA5E9",
    accentDark: "#0369A1",
    bgTop: "#F0F9FF",
    bgBottom: "#E0F2FE",
    hillBack: "#BAE6FD",
    hillFront: "#7DD3FC",
    borderTint: "#38BDF8",
  },
  {
    emoji: "🔥",
    accent: "#F43F5E",
    accentDark: "#BE123C",
    bgTop: "#FFF1F2",
    bgBottom: "#FFE4E6",
    hillBack: "#FECDD3",
    hillFront: "#FDA4AF",
    borderTint: "#FB7185",
  },
  {
    emoji: "🌟",
    accent: "#84CC16",
    accentDark: "#4D7C0F",
    bgTop: "#F7FEE7",
    bgBottom: "#ECFCCB",
    hillBack: "#D9F99D",
    hillFront: "#BEF264",
    borderTint: "#A3E635",
  },
  {
    emoji: "🏆",
    accent: "#A855F7",
    accentDark: "#7E22CE",
    bgTop: "#FAF5FF",
    bgBottom: "#F3E8FF",
    hillBack: "#E9D5FF",
    hillFront: "#D8B4FE",
    borderTint: "#C084FC",
  },
];

export function KidsRoadmapView({
  model,
  theme = DEFAULT_THEME_ID,
  tab,
  session,
  onTab,
  onPlay,
  onFinalBoss,
  extraStageUnlocked = false,
  onExtraStage,
  onClose,
  onRest,
  accessory = null,
  mascotAssets,
}: {
  model: RoadmapModel;
  theme?: ThemeId;
  tab: KidsRoadmapTab;
  session: SessionSnapshot;
  onTab: (tab: KidsRoadmapTab) => void;
  onPlay: (lessonId: string) => void;
  onFinalBoss?: () => void;
  extraStageUnlocked?: boolean;
  onExtraStage?: () => void;
  onClose: () => void;
  onRest: () => void;
  accessory?: "hat" | null;
  mascotAssets?: MascotAvatarAssets;
}) {
  const [tempMood, setTempMood] = useState<MascotAvatarMood | null>(null);
  const [pathFilter, setPathFilter] = useState<"all" | "pegada">("all");
  const [toast, setToast] = useState<string>("");
  const toastTimerRef = useRef<number | null>(null);
  const moodTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast("");
      toastTimerRef.current = null;
    }, 2800);
  }, []);

  const flashMood = useCallback((mood: MascotAvatarMood, durationMs = 1500) => {
    setTempMood(mood);
    if (moodTimerRef.current !== null) window.clearTimeout(moodTimerRef.current);
    moodTimerRef.current = window.setTimeout(() => {
      setTempMood(null);
      moodTimerRef.current = null;
    }, durationMs);
  }, []);

  useEffect(
    () => () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (moodTimerRef.current !== null) window.clearTimeout(moodTimerRef.current);
    },
    [],
  );

  const activeItem = model.boardItems[model.activeBoardIndex] ?? model.boardItems[0] ?? null;

  const board = useHorizontalBoard({
    enabled: tab === "path",
    initialFocusX: activeItem?.kidsX ?? null,
    viewportAnchorRatio: 0.36,
  });

  const effectiveMood: MascotAvatarMood =
    tempMood ??
    (session.phase === "done" || session.phase === "wrap-up"
      ? "resting"
      : model.stats.completedLessons >= model.stats.totalLessons && model.stats.totalLessons > 0
      ? "rock"
      : "normal");

  const curvePoints = useMemo(
    () => model.boardItems.map((item) => ({ x: item.kidsX, y: item.kidsY })),
    [model.boardItems],
  );
  const fullPathD = useMemo(() => buildSmoothSCurve(curvePoints), [curvePoints]);
  const completedPathD = useMemo(
    () => buildSmoothSCurve(curvePoints.slice(0, model.activeBoardIndex + 1)),
    [curvePoints, model.activeBoardIndex],
  );

  const handleLessonClick = (lesson: RoadmapLessonNode) => {
    if (board.wasDragged()) return;
    if (!lesson.unlocked) {
      flashMood("focused", 1300);
      showToast("Complete a lição anterior para destravar!");
      return;
    }
    onPlay(lesson.id);
  };

  const handleCheckpointClick = (checkpoint: RoadmapCheckpointNode) => {
    if (board.wasDragged()) return;
    if (checkpoint.completed) {
      flashMood("rock", 1600);
      showToast(
        checkpoint.stickerName
          ? `Conquistado! Adesivo "${checkpoint.stickerName}" já está no seu álbum!`
          : `Parabéns! Você completou ${checkpoint.kidsTitle}!`,
      );
      return;
    }
    if (checkpoint.unlocked) {
      flashMood("excited", 1400);
      showToast(checkpoint.kidsSubtitle);
      return;
    }
    flashMood("focused", 1300);
    showToast("Complete as fases anteriores para liberar este marco!");
  };

  const elapsedMin = Math.floor(session.elapsedSec / 60);
  const limitMin = Math.max(1, Math.round(session.minutes));
  const sessionPct = Math.min(100, Math.round((session.elapsedSec / Math.max(1, session.limitSec)) * 100));

  const earnedMedalsCount = model.medals.filter((m) => m.earned).length;
  const ownedStickersCount = model.stickers.filter((s) => s.owned).length;

  return (
    <div className="kids-rm" data-roadmap="kids" data-tab={tab}>
      {/* 1. Sky-Blue Glossy Header */}
      <header className="kids-rm-header">
        <svg className="kids-rm-clouds" preserveAspectRatio="none" viewBox="0 0 1200 90" aria-hidden="true">
          <g fill="#FFFFFF">
            <circle cx="140" cy="18" r="24" />
            <circle cx="168" cy="22" r="18" />
            <circle cx="620" cy="14" r="26" />
            <circle cx="652" cy="20" r="19" />
            <circle cx="1030" cy="18" r="24" />
            <circle cx="1060" cy="24" r="17" />
          </g>
        </svg>

        <div className="kids-rm-header-left">
          <button type="button" className="kids-jelly-btn kids-rm-back icon-action-btn" aria-label={COPY.trail.close} title={COPY.trail.close} onClick={onClose}>
            <ArrowLeftIcon size={18} />
          </button>

          <div className="kids-rm-profile">
            <div className="kids-rm-avatar-ring">
              <MascotAvatar mood={effectiveMood} size={46} assets={mascotAssets} accessory={accessory} />
            </div>
            <div className="kids-rm-profile-meta">
              <div className="kids-rm-profile-row">
                <h1 className="kids-rm-hello">{COPY.trail.hello(model.profileName)}</h1>
                <span className="kids-rm-streak" aria-label={COPY.debug.streak(model.stats.streakDays)}>
                  {COPY.trail.days(model.stats.streakDays)}
                  <FlameIcon size={12} className="kids-rm-flame" />
                </span>
              </div>
              <div className="kids-rm-level-row">
                <span className="kids-rm-level">
                  Nível {model.stats.levelNumber} {model.stats.levelLabel}
                </span>
                <div className="kids-rm-xp-track" aria-hidden="true">
                  <div className="kids-rm-xp-fill" style={{ width: `${model.stats.levelProgressPct}%` }} />
                </div>
              </div>
            </div>
          </div>
        </div>

        <nav className="kids-rm-tabs" aria-label={COPY.trail.path}>
          {(
            [
              ["path", COPY.trail.path, "🎯"],
              ["medals", COPY.trail.medals, "🏅"],
              ["stickers", COPY.trail.stickers, "⭐"],
            ] as const
          ).map(([id, label, emoji]) => (
            <button
              key={id}
              type="button"
              aria-pressed={tab === id}
              className={`kids-jelly-btn kids-rm-tab${tab === id ? " is-active" : ""}`}
              onClick={() => onTab(id)}
            >
              <span>{label}</span>
              <span aria-hidden="true">{emoji}</span>
            </button>
          ))}
        </nav>

        <div className="kids-rm-header-right">
          <div className="kids-rm-stars-pill" aria-label={`${model.stats.totalStars} de ${model.stats.maxStars} estrelas`}>
            <StarIcon size={15} filled className="kids-rm-star-gold" />
            <span>
              {model.stats.totalStars}/{model.stats.maxStars}
            </span>
          </div>

          <button type="button" className="kids-jelly-btn kids-rm-rest" onClick={onRest}>
            <MoonIcon size={14} />
            <span>{COPY.trail.rest}</span>
          </button>
        </div>
      </header>

      {/* 2. Tab Content */}
      {tab === "path" ? (
        <main className="kids-rm-main">
          {/* Chapter Quick-Jump Strip */}
          <div className="kids-rm-jumpbar">
            <div className="kids-rm-jump-pills">
              <span className="kids-rm-jump-label">Trilha de Aventura:</span>
              <button
                type="button"
                className={`kids-jelly-btn kids-rm-chapter-pill kids-rm-filter-pill${pathFilter === "all" ? " is-active" : ""}`}
                aria-pressed={pathFilter === "all"}
                onClick={() => setPathFilter("all")}
              >
                <span>{COPY.trail.allLessons}</span>
              </button>
              <button
                type="button"
                className={`kids-jelly-btn kids-rm-chapter-pill kids-rm-filter-pill${pathFilter === "pegada" ? " is-active" : ""}`}
                aria-pressed={pathFilter === "pegada"}
                onClick={() => setPathFilter("pegada")}
              >
                <span>{COPY.trail.pegadasOnly}</span>
              </button>
              {model.chapters.map((chapter, idx) => {
                const biome = BIOME_PALETTE[idx % BIOME_PALETTE.length];
                return (
                  <button
                    key={chapter.id}
                    type="button"
                    className="kids-jelly-btn kids-rm-chapter-pill"
                    style={{
                      backgroundColor: biome.accent,
                      borderBottomColor: biome.accentDark,
                    }}
                    onClick={() => board.scrollToX(chapter.lessons[0]?.kidsX ?? chapter.kidsXStart + 180)}
                  >
                    <span aria-hidden="true">{biome.emoji}</span>
                    <span>{chapter.kidsPillLabel}</span>
                  </button>
                );
              })}
              {onFinalBoss ? (
                <button
                  type="button"
                  className="kids-jelly-btn kids-rm-chapter-pill"
                  style={{
                    backgroundColor: "#EF4444",
                    borderBottomColor: "#991B1B",
                  }}
                  onClick={() => board.scrollToX(model.kidsStageWidth + 180)}
                >
                  <span aria-hidden="true">👑</span>
                  <span>FINAL BOSS</span>
                </button>
              ) : null}
              {extraStageUnlocked && onExtraStage ? (
                <button
                  type="button"
                  className="kids-jelly-btn kids-rm-chapter-pill"
                  style={{
                    backgroundColor: "#7C3AED",
                    borderBottomColor: "#4C1D95",
                  }}
                  onClick={() => board.scrollToX(model.kidsStageWidth + 540)}
                >
                  <span aria-hidden="true">⚡</span>
                  <span>EXTRA STAGE</span>
                </button>
              ) : null}
            </div>

            <div className="kids-rm-scroll-controls">
              <span className="kids-rm-drag-hint">Role ou arraste para o lado</span>
              <button
                type="button"
                className="kids-jelly-btn kids-rm-arrow-btn"
                aria-label="Rolar trilha para a esquerda"
                onClick={() => board.scrollBy(-460)}
              >
                <ChevronLeftIcon size={16} />
              </button>
              <button
                type="button"
                className="kids-jelly-btn kids-rm-arrow-btn"
                aria-label="Rolar trilha para a direita"
                onClick={() => board.scrollBy(460)}
              >
                <ChevronRightIcon size={16} />
              </button>
            </div>
          </div>

          {/* Horizontal Illustrated Board */}
          <div
            ref={board.containerRef}
            {...board.pointerHandlers}
            className={`kids-rm-viewport${board.isDragging ? " is-dragging" : ""}`}
          >
            <div
              className="kids-rm-stage"
              style={{
                width:
                  model.kidsStageWidth +
                  (onFinalBoss ? 380 : 0) +
                  (extraStageUnlocked && onExtraStage ? 360 : 0),
              }}
            >
              {/* Chapter Biomes */}
              {model.chapters.map((chapter, idx) => {
                const biome = BIOME_PALETTE[idx % BIOME_PALETTE.length];
                return (
                  <section
                    key={chapter.id}
                    className="kids-rm-biome"
                    data-unit={chapter.id}
                    data-unlocked={chapter.unlocked ? "1" : "0"}
                    style={{
                      left: chapter.kidsXStart,
                      width: chapter.kidsXEnd - chapter.kidsXStart,
                      borderColor: `color-mix(in srgb, var(--dt-border-accent, ${biome.borderTint}) 55%, ${biome.borderTint})`,
                      background: `linear-gradient(180deg, color-mix(in srgb, ${biome.accent} 10%, transparent) 0%, color-mix(in srgb, ${biome.accent} 22%, transparent) 100%)`,
                    }}
                  >
                    <svg className="kids-rm-hills" viewBox="0 0 1000 180" preserveAspectRatio="none" aria-hidden="true">
                      <path
                        d="M0 120 Q220 20 480 95 T1000 75 V180 H0 Z"
                        fill={`color-mix(in srgb, var(--dt-brand-secondary, ${biome.hillBack}) 42%, ${biome.hillBack})`}
                        opacity="0.45"
                      />
                      <path
                        d="M0 145 Q300 75 620 130 T1000 115 V180 H0 Z"
                        fill={`color-mix(in srgb, var(--dt-brand-primary, ${biome.hillFront}) 36%, ${biome.hillFront})`}
                        opacity="0.35"
                      />
                    </svg>

                    <div className="kids-rm-biome-head">
                      <span
                        className="kids-rm-biome-badge"
                        style={{ backgroundColor: biome.accent, borderBottomColor: biome.accentDark }}
                      >
                        CAPÍTULO {chapter.order}: {chapter.title.toUpperCase()} {biome.emoji}
                      </span>
                      <span className="kids-rm-biome-progress">
                        Progresso: {chapter.completedCount}/{chapter.totalCount}{" "}
                        {chapter.totalCount === 1 ? "lição" : "lições"} • {chapter.progressPct}%
                      </span>
                    </div>
                  </section>
                );
              })}

              {/* SVG Biome Props + S-Curve Road */}
              <svg
                width={model.kidsStageWidth}
                height={model.kidsStageHeight}
                viewBox={`0 0 ${model.kidsStageWidth} ${model.kidsStageHeight}`}
                className="kids-rm-road-svg"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                {model.chapters.map((chapter, idx) => (
                  <BiomePropSvg key={chapter.id} chapter={chapter} variant={idx % 4} />
                ))}
                {fullPathD ? (
                  <>
                    <path d={fullPathD} fill="none" stroke="#FFFFFF" strokeWidth="38" strokeLinecap="round" />
                    <path d={fullPathD} fill="none" stroke="#E2E8F0" strokeWidth="26" strokeLinecap="round" />
                    {completedPathD ? (
                      <path d={completedPathD} fill="none" stroke="#FDBA74" strokeWidth="26" strokeLinecap="round" />
                    ) : null}
                    <path
                      d={fullPathD}
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth="4.5"
                      strokeDasharray="10 12"
                      strokeLinecap="round"
                    />
                  </>
                ) : null}
              </svg>

              {/* Lesson & Milestone Nodes */}
              {model.boardItems.map((item, idx) => {
                const biome = BIOME_PALETTE[item.unitIndex % BIOME_PALETTE.length];
                const isActive = idx === model.activeBoardIndex && item.kind === "lesson" && !item.passed;

                if (item.kind === "checkpoint") {
                  return (
                    <div
                      key={item.id}
                      className="kids-rm-node-wrap"
                      style={{
                        left: item.kidsX,
                        top: `${(item.kidsY / model.kidsStageHeight) * 100}%`,
                      }}
                    >
                      <button
                        type="button"
                        className="kids-rm-node-btn"
                        data-checkpoint={item.id}
                        data-status={item.status}
                        aria-label={`${item.kidsTitle}. ${item.kidsSubtitle}`}
                        onClick={() => handleCheckpointClick(item)}
                      >
                        <RewardNodeSvg
                          type={item.rewardKind}
                          claimed={item.completed}
                          unlocked={item.unlocked}
                        />
                        {!item.unlocked ? (
                          <span className="kids-rm-lock-badge" aria-hidden="true">
                            <LockIcon size={13} />
                          </span>
                        ) : null}
                      </button>

                      <div className="kids-rm-label-pill">
                        <div className="kids-rm-label-title">{item.kidsTitle}</div>
                        <div className="kids-rm-label-sub">
                          {item.completed ? "Conquistado! 🎉" : item.kidsSubtitle}
                        </div>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={item.id}
                    className="kids-rm-node-wrap"
                    style={{
                      left: item.kidsX,
                      top: `${(item.kidsY / model.kidsStageHeight) * 100}%`,
                    }}
                  >
                    {isActive ? (
                      <div className="kids-rm-mascot-pin">
                        <MascotAvatar mood={effectiveMood} size={86} assets={mascotAssets} accessory={accessory} />
                        <span className="kids-rm-here-pill">Você está aqui!</span>
                      </div>
                    ) : null}

                    <button
                      type="button"
                      className={`kids-rm-node-btn${isActive ? " is-active" : ""}`}
                      data-lesson={item.id}
                      data-unlocked={item.unlocked ? "1" : "0"}
                      data-earned={item.passed ? "1" : "0"}
                      aria-label={item.unlocked ? item.title : `${item.title}. ${COPY.trail.locked}`}
                      onClick={() => handleLessonClick(item)}
                    >
                      {isActive ? <span className="kids-rm-pulse-ring" aria-hidden="true" /> : null}
                      <DrumPadNodeSvg
                        state={item.passed ? "completed" : item.unlocked ? "active" : "locked"}
                        accent={biome.accent}
                      />
                      {!item.unlocked ? (
                        <span className="kids-rm-lock-badge" aria-hidden="true">
                          <LockIcon size={13} />
                        </span>
                      ) : null}
                    </button>

                    <div
                      className={`kids-rm-stars-arc${item.sharp ? " is-platinum" : ""}`}
                      aria-label={item.sharp ? "Afiado — Maestria comprovada" : COPY.debug.stars(item.stars)}
                    >
                      {item.sharp ? (
                        <PlatinumStar size={28} label="Afiado — Maestria comprovada" />
                      ) : (
                        [1, 2, 3].map((s) => (
                          <StarIcon
                            key={s}
                            size={16}
                            filled
                            className={`kids-rm-arc-star${s === 2 ? " is-mid" : ""}${
                              s <= item.stars ? " is-earned" : " is-empty"
                            }`}
                          />
                        ))
                      )}
                    </div>

                    <div className={`kids-rm-label-pill${pathFilter === "pegada" && !item.pegada ? " is-dimmed" : ""}`}>
                      <div className="kids-rm-label-title">{item.title}</div>
                      {item.pegada ? <div className="kids-rm-pegada-badge">{COPY.trail.pegada}</div> : null}
                      {item.consistency.completedRunsCount > 0 ? (
                        <div
                          className={`kids-rm-consistency-pill is-status-${item.consistency.status}`}
                          data-consistency-status={item.consistency.status}
                        >
                          <span className="kids-rm-consistency-text">
                            {item.consistency.cardPillLabel}
                          </span>
                          <span className="kids-rm-consistency-track" aria-hidden="true">
                            <span
                              className="kids-rm-consistency-fill"
                              style={{ width: `${item.consistency.consistencyAvgPercent}%` }}
                            />
                          </span>
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              })}

              {onFinalBoss ? (
                <div
                  className="kids-rm-node-wrap"
                  style={{
                    left: model.kidsStageWidth + 170,
                    top: "52%",
                  }}
                >
                  <FinalBossCard theme={theme} experienceMode="kids" stage="final-boss" variant="roadmap-node" onLaunch={onFinalBoss} />
                </div>
              ) : null}
              {extraStageUnlocked && onExtraStage ? (
                <div
                  className="kids-rm-node-wrap"
                  style={{
                    left: model.kidsStageWidth + 530,
                    top: "52%",
                  }}
                >
                  <FinalBossCard theme={theme} experienceMode="kids" stage="extra-stage" variant="roadmap-node" onLaunch={onExtraStage} />
                </div>
              ) : null}
            </div>
          </div>

          {/* Floating Bottom Cards: Session Goal + Next Challenge */}
          <div className="kids-rm-dock">
            <div className="kids-rm-dock-card is-session">
              <div className="kids-rm-dock-row">
                <span className="kids-rm-dock-heading">Sessão de Hoje ⏱️</span>
                <span className="kids-rm-dock-val">
                  {elapsedMin}/{limitMin} min
                </span>
              </div>
              <div className="kids-rm-dock-sub">
                {session.message ?? `Pratique até ${limitMin} minutos!`}
              </div>
              <div className="kids-rm-bar-track">
                <div className="kids-rm-bar-fill" style={{ width: `${Math.max(session.phase === "idle" ? 8 : 12, sessionPct)}%` }} />
              </div>
            </div>

            {model.nextLesson ? (
              <div className="kids-rm-dock-card is-next">
                <div className="kids-rm-next-copy">
                  <div className="kids-rm-next-kicker">
                    {model.activeLessonId ? "Próximo Desafio 🎯" : "Trilha Completa 🏆"}
                  </div>
                  <div className="kids-rm-next-title">{model.nextLesson.title}</div>
                </div>

                <button
                  type="button"
                  className="kids-jelly-btn kids-rm-play-cta"
                  onClick={() => {
                    if (!model.nextLesson) return;
                    board.scrollToX(model.nextLesson.kidsX);
                    onPlay(model.nextLesson.id);
                  }}
                >
                  <PlayIcon size={14} />
                  <span>{model.activeLessonId ? "Jogar!" : "Tocar de novo"}</span>
                </button>
              </div>
            ) : null}
          </div>
        </main>
      ) : tab === "medals" ? (
        <main className="kids-rm-subpage is-medals">
          <div className="kids-rm-subpage-inner">
            <div className="kids-rm-subpage-head">
              <div>
                <h2>Suas Medalhas 🏅</h2>
                <p>Complete as lições da Trilha de Aventura para colecionar todas!</p>
              </div>
              <div className="kids-rm-subpage-count">
                {earnedMedalsCount} / {model.medals.length} conquistadas
              </div>
            </div>

            <div className="kids-rm-medals-grid">
              {model.medals.map((medal) => (
                <article
                  key={medal.lessonId}
                  className={`kids-rm-medal-card${medal.earned ? " is-earned" : " is-locked"}`}
                  data-lesson={medal.lessonId}
                  data-earned={medal.earned ? "1" : "0"}
                >
                  <div className="kids-rm-medal-top">
                    <div className="kids-rm-medal-icon">
                      <Badge kind={medal.badge} earned={medal.earned} />
                    </div>
                    <span className={`kids-rm-status-chip${medal.earned ? " is-earned" : ""}`}>
                      {medal.earned ? "Conquistada!" : medal.unlocked ? "Disponível" : "Bloqueada"}
                    </span>
                  </div>
                  <h3>{medal.title}</h3>
                  <p>{medal.description}</p>
                  <div
                    className={`kids-rm-medal-stars${medal.platinum ? " is-platinum" : ""}`}
                    aria-label={medal.platinum ? "Afiado — Maestria comprovada" : COPY.debug.stars(medal.stars)}
                  >
                    {medal.platinum ? (
                      <PlatinumStar size={26} showText text="Afiado" label="Afiado — Maestria comprovada" />
                    ) : (
                      [1, 2, 3].map((s) => (
                        <StarIcon
                          key={s}
                          size={16}
                          filled
                          className={s <= medal.stars ? "kids-rm-star-gold" : "kids-rm-star-muted"}
                        />
                      ))
                    )}
                  </div>
                </article>
              ))}
            </div>
          </div>
        </main>
      ) : (
        <main className="kids-rm-subpage is-stickers">
          <div className="kids-rm-subpage-inner">
            <div className="kids-rm-subpage-head">
              <div>
                <h2>Álbum de Adesivos ⭐</h2>
                <p>
                  {ownedStickersCount > 0
                    ? "Complete lições, conquiste 3 estrelas e mantenha sua sequência para colar todos!"
                    : COPY.trail.emptyAlbum}
                </p>
              </div>
              <div className="kids-rm-subpage-count is-pink">
                {ownedStickersCount} / {model.stickers.length} colados
              </div>
            </div>

            <div className="kids-rm-stickers-grid">
              {model.stickers.map((sticker, idx) => (
                <article
                  key={sticker.id}
                  className={`kids-rm-sticker-card${sticker.owned ? " is-owned" : ""}`}
                  data-sticker={sticker.id}
                  data-owned={sticker.owned ? "1" : "0"}
                >
                  <div
                    className="kids-rm-sticker-circle"
                    style={{
                      backgroundColor: sticker.owned
                        ? STICKER_BGS[idx % STICKER_BGS.length]
                        : "#E2E8F0",
                    }}
                  >
                    <StickerArtSvg index={idx} />
                  </div>
                  <span className="kids-rm-sticker-tag">{sticker.tag}</span>
                  <h3>{sticker.owned ? sticker.name : "???"}</h3>
                </article>
              ))}
            </div>
          </div>
        </main>
      )}

      {toast ? (
        <div className="kids-rm-toast" role="status" aria-live="polite">
          {toast}
        </div>
      ) : null}
    </div>
  );
}

const STICKER_BGS = [
  "#FFE4DF",
  "#FEF3C7",
  "#FCE7F3",
  "#FFEDD5",
  "#EDE9FE",
  "#D1FAE5",
  "#DBEAFE",
  "#FEF9C3",
] as const;

function DrumPadNodeSvg({
  state,
  accent,
}: {
  state: "completed" | "active" | "locked";
  accent: string;
}) {
  const shellFill = state === "locked" ? "#CBD5E1" : state === "active" ? "#FBBF24" : accent;
  const strokeCol = state === "locked" ? "#64748B" : "#291512";

  return (
    <svg viewBox="0 0 96 82" className="kids-rm-pad-svg" aria-hidden="true">
      <ellipse cx="48" cy="70" rx="36" ry="9" fill="rgba(15,23,42,0.16)" />
      <path d="M14 28 V56 A34 12 0 0 0 82 56 V28 Z" fill={shellFill} stroke={strokeCol} strokeWidth="3" />
      <path d="M21 34 V53 L29 56 V34 Z" fill="rgba(255,255,255,0.32)" />
      <rect x="20" y="40" width="5" height="10" rx="2.5" fill="#FEF08A" stroke={strokeCol} strokeWidth="1.5" />
      <rect x="71" y="40" width="5" height="10" rx="2.5" fill="#FEF08A" stroke={strokeCol} strokeWidth="1.5" />
      <ellipse cx="48" cy="28" rx="36" ry="13" fill="#FFF7D6" stroke={strokeCol} strokeWidth="3" />
      <ellipse
        cx="48"
        cy="27"
        rx="29"
        ry="9"
        fill={state === "locked" ? "#E2E8F0" : "#FFFFFF"}
        stroke="#CBD5E1"
        strokeWidth="1.4"
      />
      {state !== "locked" ? (
        <g stroke="#92400E" strokeWidth="2.8" strokeLinecap="round">
          <line x1="29" y1="21" x2="65" y2="33" />
          <line x1="67" y1="21" x2="31" y2="33" />
        </g>
      ) : null}
    </svg>
  );
}

function RewardNodeSvg({
  type,
  claimed,
  unlocked,
}: {
  type: RoadmapRewardKind;
  claimed: boolean;
  unlocked: boolean;
}) {
  const opacity = unlocked || claimed ? 1 : 0.55;

  if (type === "chest") {
    return (
      <svg viewBox="0 0 96 86" className="kids-rm-reward-svg" style={{ opacity }} aria-hidden="true">
        {claimed ? (
          <g className="kids-anim-rays" stroke="#FACC15" strokeWidth="3" strokeLinecap="round">
            <line x1="48" y1="4" x2="48" y2="16" />
            <line x1="22" y1="12" x2="30" y2="21" />
            <line x1="74" y1="12" x2="66" y2="21" />
            <line x1="12" y1="28" x2="22" y2="30" />
            <line x1="84" y1="28" x2="74" y2="30" />
          </g>
        ) : null}
        <ellipse cx="48" cy="76" rx="34" ry="7" fill="rgba(15,23,42,0.16)" />
        <rect x="16" y="36" width="64" height="36" rx="9" fill="#B45309" stroke="#451A03" strokeWidth="3" />
        <path
          d={claimed ? "M14 36 L24 14 H72 L82 36 Z" : "M16 38 C16 20, 80 20, 80 38 Z"}
          fill="#F59E0B"
          stroke="#451A03"
          strokeWidth="3"
        />
        {claimed ? <ellipse cx="48" cy="36" rx="24" ry="7" fill="#FDE047" /> : null}
        <rect x="42" y="24" width="12" height="48" fill="#FB7185" stroke="#881337" strokeWidth="2" />
        <rect x="39" y="40" width="18" height="13" rx="3.5" fill="#FDE047" stroke="#854D0E" strokeWidth="2.2" />
      </svg>
    );
  }

  if (type === "medal") {
    return (
      <svg viewBox="0 0 92 88" className="kids-rm-reward-svg" style={{ opacity }} aria-hidden="true">
        <path d="M30 8 L44 38 L26 44 L16 14 Z" fill="#EF4444" stroke="#7F1D1D" strokeWidth="2.5" />
        <path d="M62 8 L48 38 L66 44 L76 14 Z" fill="#F97316" stroke="#7C2D12" strokeWidth="2.5" />
        <circle cx="46" cy="54" r="25" fill="#FBBF24" stroke="#92400E" strokeWidth="3" />
        <circle cx="46" cy="54" r="18" fill="#FEF08A" stroke="#D97706" strokeWidth="2" />
        <path
          d="M46 41 L49.5 49 L58 50 L51.8 55.8 L53.5 64 L46 59.8 L38.5 64 L40.2 55.8 L34 50 L42.5 49 Z"
          fill="#F59E0B"
        />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 92 88" className="kids-rm-reward-svg" style={{ opacity }} aria-hidden="true">
      <ellipse cx="46" cy="78" rx="30" ry="6" fill="rgba(15,23,42,0.16)" />
      <path d="M22 20 C8 20, 8 44, 26 46" fill="none" stroke="#D97706" strokeWidth="5" strokeLinecap="round" />
      <path d="M70 20 C84 20, 84 44, 66 46" fill="none" stroke="#D97706" strokeWidth="5" strokeLinecap="round" />
      <path
        d="M24 14 H68 V36 C68 51, 58 60, 46 60 C34 60, 24 51, 24 36 Z"
        fill="#FACC15"
        stroke="#854D0E"
        strokeWidth="3"
      />
      <rect x="40" y="60" width="12" height="10" fill="#EAB308" stroke="#854D0E" strokeWidth="2.5" />
      <rect x="28" y="68" width="36" height="9" rx="4.5" fill="#CA8A04" stroke="#713F12" strokeWidth="2.5" />
    </svg>
  );
}

function BiomePropSvg({ chapter, variant }: { chapter: RoadmapChapter; variant: number }) {
  const anchorX = chapter.kidsXStart + 90;
  if (variant === 0) {
    return (
      <g>
        <g transform={`translate(${anchorX + 160}, 360) rotate(-12)`}>
          <ellipse cx="42" cy="54" rx="32" ry="9" fill="rgba(180,60,40,0.16)" />
          <path d="M12 22 V46 A30 10 0 0 0 72 46 V22 Z" fill="#FF7A66" stroke="#7C2D12" strokeWidth="2.4" />
          <ellipse cx="42" cy="22" rx="31" ry="10.5" fill="#FFFBEB" stroke="#7C2D12" strokeWidth="2.4" />
          <line x1="20" y1="15" x2="58" y2="26" stroke="#B45309" strokeWidth="3.2" strokeLinecap="round" />
          <line x1="64" y1="15" x2="26" y2="26" stroke="#B45309" strokeWidth="3.2" strokeLinecap="round" />
        </g>
        <text x={anchorX + 460} y="130" fontSize="28" fill="#FF6B57" opacity="0.45">
          ♫
        </text>
      </g>
    );
  }
  if (variant === 1) {
    return (
      <g>
        <g transform={`translate(${anchorX + 20}, 355)`}>
          <ellipse cx="52" cy="78" rx="46" ry="9" fill="rgba(180,110,10,0.18)" />
          <circle cx="52" cy="44" r="36" fill="#F59E0B" stroke="#78350F" strokeWidth="3" />
          <circle cx="52" cy="44" r="29" fill="#FFFBEB" stroke="#D97706" strokeWidth="2.4" />
          <circle cx="63" cy="52" r="7" fill="#78350F" />
          <rect x="44" y="64" width="16" height="18" rx="4" fill="#94A3B8" stroke="#334155" strokeWidth="2" />
          <line x1="52" y1="64" x2="52" y2="44" stroke="#334155" strokeWidth="3" />
          <circle cx="52" cy="42" r="5" fill="#F8FAFC" stroke="#334155" strokeWidth="2" />
        </g>
      </g>
    );
  }
  if (variant === 2) {
    return (
      <g>
        <g transform={`translate(${anchorX + 20}, 125)`}>
          <line x1="42" y1="14" x2="42" y2="112" stroke="#475569" strokeWidth="3.5" strokeLinecap="round" />
          <line x1="42" y1="92" x2="24" y2="115" stroke="#475569" strokeWidth="3" strokeLinecap="round" />
          <line x1="42" y1="92" x2="60" y2="115" stroke="#475569" strokeWidth="3" strokeLinecap="round" />
          <ellipse cx="42" cy="36" rx="28" ry="6.5" fill="#FBBF24" stroke="#92400E" strokeWidth="2" />
          <ellipse cx="42" cy="29" rx="28" ry="6.5" fill="#FDE047" stroke="#92400E" strokeWidth="2" />
        </g>
      </g>
    );
  }
  return (
    <g>
      <g transform={`translate(${anchorX + 180}, 355)`}>
        <line x1="42" y1="22" x2="42" y2="90" stroke="#475569" strokeWidth="3.2" />
        <ellipse
          cx="42"
          cy="24"
          rx="34"
          ry="8"
          transform="rotate(-12 42 24)"
          fill="#FACC15"
          stroke="#92400E"
          strokeWidth="2.2"
        />
        <circle cx="42" cy="23" r="6" fill="#FEF08A" stroke="#92400E" strokeWidth="1.6" />
        <text x="72" y="16" fontSize="18" fill="#8B5CF6">
          ✦
        </text>
      </g>
    </g>
  );
}

function StickerArtSvg({ index }: { index: number }) {
  const kind = index % 8;
  if (kind === 0) {
    return (
      <svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        <line x1="12" y1="52" x2="52" y2="12" stroke="#D97706" strokeWidth="6" strokeLinecap="round" />
        <line x1="52" y1="52" x2="12" y2="12" stroke="#F59E0B" strokeWidth="6" strokeLinecap="round" />
        <circle cx="52" cy="12" r="4.5" fill="#FFFBEB" stroke="#92400E" strokeWidth="1.8" />
        <circle cx="12" cy="12" r="4.5" fill="#FFFBEB" stroke="#92400E" strokeWidth="1.8" />
      </svg>
    );
  }
  if (kind === 1) {
    return (
      <svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        <path d="M24 46 V18 L48 12 V40" fill="none" stroke="#EC4899" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        <ellipse cx="19" cy="46" rx="8" ry="6" fill="#EC4899" />
        <ellipse cx="43" cy="40" rx="8" ry="6" fill="#EC4899" />
      </svg>
    );
  }
  if (kind === 2) {
    return (
      <svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        <path
          d="M32 6 L39 23 L58 24 L43 36 L48 55 L32 45 L16 55 L21 36 L6 24 L25 23 Z"
          fill="#FACC15"
          stroke="#B45309"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (kind === 3) {
    return (
      <svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        <path
          d="M14 26 L18 10 L30 20 H34 L46 10 L50 26 C54 38, 46 52, 32 52 C18 52, 10 38, 14 26 Z"
          fill="#FB923C"
          stroke="#7C2D12"
          strokeWidth="2.5"
        />
        <circle cx="24" cy="34" r="3.5" fill="#291512" />
        <circle cx="40" cy="34" r="3.5" fill="#291512" />
        <path d="M28 41 Q32 45 36 41" fill="none" stroke="#291512" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 4) {
    return (
      <svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        <polygon points="36,6 14,36 30,36 26,58 50,26 34,26" fill="#A855F7" stroke="#581C87" strokeWidth="2.5" strokeLinejoin="round" />
      </svg>
    );
  }
  if (kind === 5) {
    return (
      <svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        <path d="M12 24 V44 A20 7 0 0 0 52 44 V24 Z" fill="#10B981" stroke="#064E3B" strokeWidth="2.5" />
        <ellipse cx="32" cy="24" rx="20" ry="7" fill="#FEF08A" stroke="#064E3B" strokeWidth="2.5" />
      </svg>
    );
  }
  if (kind === 6) {
    return (
      <svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        <path d="M14 36 C14 14, 50 14, 50 36" fill="none" stroke="#0284C7" strokeWidth="5" strokeLinecap="round" />
        <rect x="8" y="32" width="11" height="18" rx="5" fill="#38BDF8" stroke="#0C4A6E" strokeWidth="2.2" />
        <rect x="45" y="32" width="11" height="18" rx="5" fill="#38BDF8" stroke="#0C4A6E" strokeWidth="2.2" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
      <path d="M10 46 L14 20 L26 32 L32 14 L38 32 L50 20 L54 46 Z" fill="#FACC15" stroke="#854D0E" strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  );
}
