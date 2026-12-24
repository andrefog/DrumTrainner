import { useMemo, useState, type CSSProperties } from "react";
import { formatHandLabel, HAND_VISUAL_COLORS, resolveDisplayHand } from "../../notation/sticking";
import { DEFAULT_COLORS, type PieceColors } from "../../pieces/colors";
import type { ExerciseCategory, ExerciseLevel } from "../../train/library";
import { DEFAULT_THEME_ID, type ThemeId } from "../../theme/themes";
import { DrumPieceIcon, type DrumPieceId } from "../DrumPieceIcon";
import { FinalBossCard } from "../FinalBossCard";
import { PlatinumStar } from "../PlatinumStar";
import { playMascotArt, playMascotLabel } from "../mascot/art";
import { resolveMascotForSession, type MascotChoice } from "../mascot/mood";
import type { DrillsNavContext } from "../navigationStack";
import {
  DRILL_CATEGORIES_META,
  DRILL_CATEGORY_ORDER,
  countDrillsByCategory,
  filterDrills,
  type DrillItem,
} from "./drillsModel";
import "./drills-kids.css";

const SHORT_ISLAND_LABEL: Record<ExerciseCategory, string> = {
  grooves: "Ritmos",
  fills: "Viradas",
  rudiments: "Mãos",
  feet: "Pés",
  songs: "Pegadas",
};

const VISUAL_DIFFICULTIES: readonly {
  id: ExerciseLevel | "all";
  ariaLabel: string;
  bolts: number;
  tone: "all" | "easy" | "medium" | "hard";
}[] = [
  { id: "all", ariaLabel: "Todas as dificuldades", bolts: 0, tone: "all" },
  { id: "Fácil", ariaLabel: "Dificuldade fácil", bolts: 1, tone: "easy" },
  { id: "Médio", ariaLabel: "Dificuldade média", bolts: 2, tone: "medium" },
  { id: "Difícil", ariaLabel: "Dificuldade difícil", bolts: 3, tone: "hard" },
];

function speedVisual(bpm: number): { emoji: string; label: string } {
  if (bpm <= 85) return { emoji: "🐢", label: "Ritmo calmo" };
  if (bpm <= 115) return { emoji: "🐇", label: "Ritmo médio" };
  return { emoji: "🚀", label: "Ritmo rápido" };
}

function levelBolts(level: ExerciseLevel): { count: number; tone: "easy" | "medium" | "hard" } {
  if (level === "Fácil") return { count: 1, tone: "easy" };
  if (level === "Médio") return { count: 2, tone: "medium" };
  return { count: 3, tone: "hard" };
}

export function KidsDrillsView({
  theme = DEFAULT_THEME_ID,
  catalog,
  dailyChallenge,
  colors,
  mascotChoice = "random",
  useUniversalStickingNotation,
  leftHanded = false,
  previewDrillId,
  onTogglePreview,
  onOpenTrainer,
  onFinalBoss,
  extraStageUnlocked = false,
  onExtraStage,
  navContext,
  onNavContextChange,
  onBack,
}: {
  theme?: ThemeId;
  catalog: readonly DrillItem[];
  dailyChallenge: DrillItem | null;
  colors: PieceColors;
  mascotChoice?: MascotChoice;
  useUniversalStickingNotation: boolean;
  leftHanded?: boolean;
  previewDrillId: string | null;
  onTogglePreview: (drill: DrillItem) => void;
  onOpenTrainer: (drill: DrillItem) => void;
  onFinalBoss?: () => void;
  extraStageUnlocked?: boolean;
  onExtraStage?: () => void;
  navContext?: DrillsNavContext;
  onNavContextChange?: (patch: Partial<DrillsNavContext>) => void;
  onBack: () => void;
}) {
  const [localCategory, setLocalCategory] = useState<ExerciseCategory>(navContext?.category ?? "grooves");
  const [localDifficulty, setLocalDifficulty] = useState<ExerciseLevel | "all">(navContext?.difficulty ?? "all");
  const category = navContext ? navContext.category : localCategory;
  const difficulty = navContext ? navContext.difficulty : localDifficulty;
  const setCategory = (next: ExerciseCategory) => {
    setLocalCategory(next);
    onNavContextChange?.({ category: next });
  };
  const setDifficulty = (next: ExerciseLevel | "all") => {
    setLocalDifficulty(next);
    onNavContextChange?.({ difficulty: next });
  };
  // Linked profile mascot (or random on mount) fixed in the "animated" mood
  const [dailyMascotState, setDailyMascotState] = useState(() => ({
    choice: mascotChoice,
    id: resolveMascotForSession(mascotChoice),
  }));
  if (dailyMascotState.choice !== mascotChoice) {
    setDailyMascotState({ choice: mascotChoice, id: resolveMascotForSession(mascotChoice) });
  }
  const dailyMascotId = dailyMascotState.id;

  const counts = useMemo(() => countDrillsByCategory(catalog), [catalog]);
  const totalStars = useMemo(() => catalog.reduce((acc, d) => acc + d.stars, 0), [catalog]);
  const filtered = useMemo(
    () =>
      filterDrills(catalog, {
        category,
        difficulty,
        meter: "all",
        status: "all",
        query: "",
      }),
    [catalog, category, difficulty],
  );

  const activeMeta = DRILL_CATEGORIES_META[category];

  return (
    <div className={`kids-drills${previewDrillId ? " has-dock" : ""}`} data-screen="drills">
      {/* Compact Edge-to-Edge Header */}
      <header className="kids-drills-header">
        <div className="kids-drills-header-inner">
          <button type="button" className="kids-drills-back" aria-label="Voltar" title="Voltar" onClick={onBack}>
            <span aria-hidden="true">←</span>
          </button>

          <div className="kids-drills-brand">
            <span className="kids-drills-brand-icon" aria-hidden="true">
              🥁
            </span>
            <h1 className="kids-drills-title">Treinos</h1>
          </div>

          <div className="kids-drills-counter" aria-label={`${totalStars} estrelas conquistadas`}>
            <span aria-hidden="true">⭐</span>
            <span>{totalStars}</span>
          </div>
        </div>
      </header>

      <main className="kids-drills-main">
        <div className="kids-drills-container">
          {/* Equal-Width Balloon/Jelly Thematic Islands (100% width) */}
          <section className="kids-islands" aria-label="Ilhas temáticas de treinos">
            {DRILL_CATEGORY_ORDER.map((catId) => {
              const meta = DRILL_CATEGORIES_META[catId];
              const active = category === catId;
              return (
                <button
                  key={catId}
                  type="button"
                  className={`kids-island-btn${active ? " is-active" : ""}`}
                  style={
                    {
                      "--island-accent": meta.accent,
                      "--island-dark": meta.accentDark,
                    } as CSSProperties
                  }
                  aria-pressed={active}
                  aria-label={`${SHORT_ISLAND_LABEL[catId]} (${counts[catId]})`}
                  onClick={() => setCategory(catId)}
                >
                  <span className="kids-island-art" aria-hidden="true">
                    <IslandIllustration id={catId} />
                  </span>
                  <span className="kids-island-label-row">
                    <span className="kids-island-name">{SHORT_ISLAND_LABEL[catId]}</span>
                    <span className="kids-island-count">{counts[catId]}</span>
                  </span>
                </button>
              );
            })}
          </section>

          {/* Edge-to-Edge Daily Challenge Banner (Visual-first, fixed WebP animated mascot) */}
          {dailyChallenge ? (
            <section className="kids-daily-banner" aria-label="Desafio do Dia">
              <div className="kids-daily-mascot">
                <img
                  src={playMascotArt(dailyMascotId, "animated")}
                  alt={playMascotLabel(dailyMascotId, "animated")}
                  draggable={false}
                />
              </div>

              <div className="kids-daily-center">
                <div className="kids-daily-top-row">
                  <span className="kids-daily-badge">✨ Desafio do Dia</span>
                  <div
                    className={`kids-stars is-lg${dailyChallenge.platinum ? " is-platinum" : ""}`}
                    aria-label={dailyChallenge.platinum ? "Platina — 100% de acerto" : `${dailyChallenge.stars} de 3 estrelas`}
                  >
                    {dailyChallenge.platinum ? (
                      <PlatinumStar size={32} />
                    ) : (
                      [1, 2, 3].map((n) => (
                        <span key={n} className={n <= dailyChallenge.stars ? "is-lit" : ""}>
                          ★
                        </span>
                      ))
                    )}
                  </div>
                </div>

                <h2 className="kids-daily-title">{dailyChallenge.title}</h2>

                <div className="kids-daily-visuals">
                  <div className="kids-piece-row" aria-hidden="true">
                    {dailyChallenge.pieces.slice(0, 4).map((piece) => (
                      <span key={piece} className="kids-piece-badge">
                        <DrumPieceIcon
                          piece={piece as DrumPieceId}
                          color={colors[piece] ?? DEFAULT_COLORS[piece]}
                          size={28}
                          decorative
                        />
                      </span>
                    ))}
                  </div>
                  <div className="kids-daily-strip-wrap">
                    <KidsBeatStrip drill={dailyChallenge} colors={colors} compact />
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="kids-daily-play-btn"
                aria-label={`Tocar Desafio do Dia: ${dailyChallenge.title}`}
                onClick={() => onOpenTrainer(dailyChallenge)}
              >
                <PlayGlyph size={28} />
              </button>
            </section>
          ) : null}

          {/* Purely Visual Difficulty Filter Bar (Zero text labels for Easy/Medium/Hard) */}
          <section className="kids-filter-bar" aria-label="Filtrar por dificuldade">
            <div className="kids-section-heading">
              <span className="kids-section-art" aria-hidden="true">
                <IslandIllustration id={category} />
              </span>
              <h2>{SHORT_ISLAND_LABEL[category]}</h2>
              <span className="kids-section-pill">{filtered.length}</span>
            </div>

            <div className="kids-diff-pills" role="group" aria-label="Nível de dificuldade">
              {VISUAL_DIFFICULTIES.map((opt) => {
                const active = difficulty === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    className={`kids-diff-pill is-${opt.tone}${active ? " is-active" : ""}`}
                    aria-pressed={active}
                    aria-label={opt.ariaLabel}
                    title={opt.ariaLabel}
                    onClick={() => setDifficulty(opt.id)}
                  >
                    {opt.tone === "all" ? (
                      <AllGridIcon />
                    ) : (
                      <span className="kids-bolts-row" aria-hidden="true">
                        {Array.from({ length: opt.bolts }, (_, idx) => (
                          <BoltGlyph key={idx} size={18} />
                        ))}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Edge-to-Edge Auto-Fill Visual Cards Grid */}
          {filtered.length === 0 ? (
            <div className="kids-empty-state">
              <span className="kids-empty-emoji" aria-hidden="true">
                🥁
              </span>
              <button
                type="button"
                className="kids-empty-reset"
                aria-label={`Mostrar todos os treinos de ${activeMeta.kidsLabel}`}
                onClick={() => setDifficulty("all")}
              >
                <AllGridIcon />
                <span>Ver todos</span>
              </button>
            </div>
          ) : (
            <div className="kids-drills-grid">
              {filtered.map((drill) => {
                const isPreviewing = previewDrillId === drill.id;
                const speed = speedVisual(drill.bpm);
                const bolts = levelBolts(drill.difficulty);
                const meta = DRILL_CATEGORIES_META[drill.category];

                return (
                  <article
                    key={drill.id}
                    className={`kids-drill-card${isPreviewing ? " is-playing" : ""}`}
                    style={
                      {
                        "--card-accent": meta.accent,
                        "--card-dark": meta.accentDark,
                      } as CSSProperties
                    }
                    onClick={() => onOpenTrainer(drill)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onOpenTrainer(drill);
                      }
                    }}
                    tabIndex={0}
                    role="button"
                    aria-label={`Treinar ${drill.title}, ${drill.difficulty}, ${speed.label}`}
                  >
                    {/* Top Row: Large Visual Drum Piece Icons + Earned Stars */}
                    <div className="kids-card-top">
                      <div className="kids-card-pieces" aria-hidden="true">
                        {drill.pieces.slice(0, 3).map((piece) => (
                          <span key={piece} className="kids-card-piece-chip">
                            <DrumPieceIcon
                              piece={piece as DrumPieceId}
                              color={colors[piece] ?? DEFAULT_COLORS[piece]}
                              size={34}
                              decorative
                            />
                          </span>
                        ))}
                      </div>

                      <div
                        className={`kids-stars${drill.platinum ? " is-platinum" : ""}`}
                        aria-label={drill.platinum ? "Platina — 100% de acerto" : `${drill.stars} de 3 estrelas`}
                      >
                        {drill.platinum ? (
                          <PlatinumStar size={28} />
                        ) : (
                          [1, 2, 3].map((n) => (
                            <span key={n} className={n <= drill.stars ? "is-lit" : ""}>
                              ★
                            </span>
                          ))
                        )}
                      </div>
                    </div>

                    {/* Title + Pure Visual Speed & Level Icons (no BPM / 4/4 / Fácil text) */}
                    <div className="kids-card-title-row">
                      <h3 className="kids-card-title">{drill.title}</h3>
                      <div className="kids-card-visual-tags">
                        <span
                          className={`kids-bolt-pill is-${bolts.tone}`}
                          aria-label={`Dificuldade ${drill.difficulty}`}
                          title={drill.difficulty}
                        >
                          {Array.from({ length: bolts.count }, (_, idx) => (
                            <BoltGlyph key={idx} size={14} />
                          ))}
                        </span>
                        <span
                          className="kids-speed-icon"
                          aria-label={speed.label}
                          title={speed.label}
                        >
                          {speed.emoji}
                        </span>
                      </div>
                    </div>

                    {/* Simplified Colored Beat Strip using real --piece-color */}
                    <KidsBeatStrip drill={drill} colors={colors} />

                    {/* Color-coded hand sequence chips on Rudiments / Mãos cards */}
                    {drill.barSticking.length > 0 ? (
                      <div className="kids-sticking-strip" aria-label="Sequência de mãos">
                        {drill.barSticking.slice(0, 8).map((hand, idx) => {
                          const displayHand = resolveDisplayHand(hand, leftHanded);
                          const hc = HAND_VISUAL_COLORS[displayHand];
                          return (
                            <span
                              key={`${hand}-${idx}`}
                              className={`kids-hand-chip is-${displayHand === "R" ? "right" : "left"}`}
                              style={
                                {
                                  "--hand-bg": hc.bg,
                                  "--hand-border": hc.border,
                                } as CSSProperties
                              }
                            >
                              {formatHandLabel(hand, { useUniversalNotation: useUniversalStickingNotation, leftHanded })}
                            </span>
                          );
                        })}
                      </div>
                    ) : null}

                    {/* Touch-First Footer: Big Speaker Button (>= 50px) + Always-Visible Play Pill */}
                    <div className="kids-card-footer">
                      <button
                        type="button"
                        className={`kids-speaker-btn${isPreviewing ? " is-playing" : ""}`}
                        aria-label={isPreviewing ? `Parar prévia de ${drill.title}` : `Ouvir ${drill.title}`}
                        aria-pressed={isPreviewing}
                        onClick={(e) => {
                          e.stopPropagation();
                          onTogglePreview(drill);
                        }}
                      >
                        {isPreviewing ? <StopGlyph size={22} /> : <SpeakerWavesIcon size={24} />}
                      </button>

                      <span className="kids-card-play-pill" aria-hidden="true">
                        <PlayGlyph size={22} />
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {onFinalBoss ? (
            <section style={{ marginTop: "20px", display: "grid", gap: "14px" }} aria-label="Desafios Especiais">
              <FinalBossCard theme={theme} experienceMode="kids" stage="final-boss" variant="banner" onLaunch={onFinalBoss} />
              {extraStageUnlocked && onExtraStage ? (
                <FinalBossCard theme={theme} experienceMode="kids" stage="extra-stage" variant="banner" onLaunch={onExtraStage} />
              ) : null}
            </section>
          ) : null}
        </div>
      </main>
    </div>
  );
}

function KidsBeatStrip({
  drill,
  colors,
  compact = false,
}: {
  drill: DrillItem;
  colors: PieceColors;
  compact?: boolean;
}) {
  const slots = Math.max(4, Math.min(8, Math.round(drill.quarters * 2)));
  const span = Math.max(1, drill.quarters);

  return (
    <div className={`kids-beat-strip${compact ? " is-compact" : ""}`} aria-hidden="true">
      {Array.from({ length: slots }, (_, idx) => {
        const start = (idx / slots) * span;
        const end = ((idx + 1) / slots) * span;
        const hits = drill.barNotes.filter((n) => n.t >= start - 0.01 && n.t < end - 0.01);
        const primary = hits[0];
        const pieceColor = primary
          ? (colors[primary.piece] ?? DEFAULT_COLORS[primary.piece] ?? "#38bdf8")
          : null;

        return (
          <div key={idx} className={`kids-beat-cell${idx % 2 === 0 ? " is-downbeat" : ""}`}>
            {hits.length > 0 && pieceColor ? (
              <div className="kids-beat-dots">
                {hits.slice(0, 3).map((hit, hitIdx) => {
                  const c = colors[hit.piece] ?? DEFAULT_COLORS[hit.piece] ?? pieceColor;
                  return (
                    <span
                      key={`${hit.piece}-${hitIdx}`}
                      className="kids-beat-dot"
                      style={{ "--piece-color": c } as CSSProperties}
                    />
                  );
                })}
              </div>
            ) : (
              <span className="kids-beat-rest" />
            )}
          </div>
        );
      })}
    </div>
  );
}

function IslandIllustration({ id }: { id: ExerciseCategory }) {
  if (id === "grooves") {
    return (
      <svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        {/* Playful Drum Kit */}
        <ellipse cx="17" cy="18" rx="11" ry="4.5" fill="#FACC15" stroke="#1E293B" strokeWidth="2.4" />
        <line x1="17" y1="22.5" x2="17" y2="52" stroke="#1E293B" strokeWidth="3" strokeLinecap="round" />
        <ellipse cx="49" cy="16" rx="11" ry="4.5" fill="#34D399" stroke="#1E293B" strokeWidth="2.4" />
        <line x1="49" y1="20.5" x2="49" y2="52" stroke="#1E293B" strokeWidth="3" strokeLinecap="round" />
        <circle cx="33" cy="40" r="15" fill="#FF6B57" stroke="#1E293B" strokeWidth="2.8" />
        <circle cx="33" cy="40" r="9.5" fill="#FFF7ED" stroke="#1E293B" strokeWidth="2" />
        <rect x="21" y="23" width="11" height="9" rx="3" fill="#38BDF8" stroke="#1E293B" strokeWidth="2.2" />
        <rect x="34" y="23" width="11" height="9" rx="3" fill="#A78BFA" stroke="#1E293B" strokeWidth="2.2" />
      </svg>
    );
  }
  if (id === "fills") {
    return (
      <svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        {/* Toms cascade + lightning bolt */}
        <ellipse cx="18" cy="24" rx="11" ry="7" fill="#38BDF8" stroke="#1E293B" strokeWidth="2.5" />
        <ellipse cx="34" cy="36" rx="12" ry="7.5" fill="#A78BFA" stroke="#1E293B" strokeWidth="2.5" />
        <ellipse cx="47" cy="47" rx="11" ry="7" fill="#34D399" stroke="#1E293B" strokeWidth="2.5" />
        <path
          d="M42 6 L30 22 H40 L34 34 L52 17 H42 Z"
          fill="#FDE047"
          stroke="#1E293B"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (id === "songs") {
    return (
      <svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        {/* Music notes over a compact kit */}
        <circle cx="32" cy="38" r="16" fill="#F472B6" stroke="#1E293B" strokeWidth="2.6" />
        <circle cx="32" cy="38" r="7" fill="#FFF1F2" stroke="#1E293B" strokeWidth="2" />
        <path
          d="M22 14 V30"
          stroke="#1E293B"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <path
          d="M40 10 V26"
          stroke="#1E293B"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <path d="M22 14 H40" stroke="#1E293B" strokeWidth="3.2" strokeLinecap="round" />
        <ellipse cx="18" cy="31" rx="6" ry="4.5" fill="#FACC15" stroke="#1E293B" strokeWidth="2.2" />
        <ellipse cx="44" cy="27" rx="6" ry="4.5" fill="#38BDF8" stroke="#1E293B" strokeWidth="2.2" />
      </svg>
    );
  }
  if (id === "rudiments") {
    return (
      <svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        {/* Crossed Drumsticks + Snare pad */}
        <ellipse cx="32" cy="45" rx="20" ry="10" fill="#A78BFA" stroke="#1E293B" strokeWidth="2.6" />
        <ellipse cx="32" cy="43" rx="15" ry="6.5" fill="#FFFBEB" stroke="#1E293B" strokeWidth="2" />
        <line x1="12" y1="12" x2="46" y2="39" stroke="#F59E0B" strokeWidth="5.5" strokeLinecap="round" />
        <line x1="12" y1="12" x2="46" y2="39" stroke="#1E293B" strokeWidth="1.6" strokeLinecap="round" opacity="0.25" />
        <circle cx="47" cy="40" r="4" fill="#FDE047" stroke="#1E293B" strokeWidth="2" />
        <line x1="52" y1="12" x2="18" y2="39" stroke="#F59E0B" strokeWidth="5.5" strokeLinecap="round" />
        <circle cx="17" cy="40" r="4" fill="#FDE047" stroke="#1E293B" strokeWidth="2" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
      {/* Two Drum Pedals / Feet */}
      <rect x="9" y="18" width="19" height="36" rx="9" fill="#34D399" stroke="#1E293B" strokeWidth="2.6" />
      <rect x="14" y="25" width="9" height="16" rx="4" fill="#ECFDF5" stroke="#1E293B" strokeWidth="1.8" />
      <circle cx="18.5" cy="13" r="4.5" fill="#F97316" stroke="#1E293B" strokeWidth="2.2" />
      <rect x="36" y="14" width="19" height="36" rx="9" fill="#38BDF8" stroke="#1E293B" strokeWidth="2.6" />
      <rect x="41" y="21" width="9" height="16" rx="4" fill="#F0F9FF" stroke="#1E293B" strokeWidth="1.8" />
      <circle cx="45.5" cy="9" r="4.5" fill="#FACC15" stroke="#1E293B" strokeWidth="2.2" />
    </svg>
  );
}

function AllGridIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <rect x="3" y="3" width="8" height="8" rx="2.5" fill="#FF6B57" />
      <rect x="13" y="3" width="8" height="8" rx="2.5" fill="#F59E0B" />
      <rect x="3" y="13" width="8" height="8" rx="2.5" fill="#8B5CF6" />
      <rect x="13" y="13" width="8" height="8" rx="2.5" fill="#10B981" />
    </svg>
  );
}

function BoltGlyph({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path
        d="M13 2L4.5 13.5H11.5L10.5 22L19.5 10.5H12.5L13 2Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function SpeakerWavesIcon({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path
        d="M4 9.5V14.5H8.2L13.5 19V5L8.2 9.5H4Z"
        fill="currentColor"
      />
      <path
        d="M16.5 8.5C17.8 9.6 18.5 10.8 18.5 12C18.5 13.2 17.8 14.4 16.5 15.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      <path
        d="M19.2 5.8C21.2 7.5 22.2 9.6 22.2 12C22.2 14.4 21.2 16.5 19.2 18.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
    </svg>
  );
}

function PlayGlyph({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d="M7 4.8L19.5 12L7 19.2V4.8Z" fill="currentColor" />
    </svg>
  );
}

function StopGlyph({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor" />
    </svg>
  );
}
