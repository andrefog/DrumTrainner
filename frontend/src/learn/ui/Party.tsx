import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { ThemeId } from "../../theme/themes";
import { playMascotArt, playMascotLabel, playMascotName } from "../../ui/mascot/art";
import { resolveMascotForSession, type MascotChoice } from "../../ui/mascot/mood";
import { COPY } from "../copy";
import type { RewardEvent } from "../rewards";
import type { Unit } from "../types";
import { buildPartySummary, type PartyStickerItem } from "./partyModel";
import { PartyStickerIcon } from "./PartyStickerIcons";
import "./party.css";

const DARK_EQ_HEIGHTS = [24, 38, 30, 50, 42, 54, 34, 46, 52, 40, 28, 48, 40, 32, 26, 36, 44, 30] as const;

export type PartyProps = {
  /** Legacy reward lines (still supported when structured `events` are not supplied). */
  lines?: readonly string[];
  /** Structured reward events earned during the session. */
  events?: readonly RewardEvent[];
  /** Optional explicit sticker list override. */
  stickers?: readonly PartyStickerItem[];
  /** Curriculum units catalog used to resolve unlocked unit titles & descriptions. */
  unitsCatalog?: readonly Unit[];
  /** Active profile theme (Infantil, Estúdio Escuro, Estúdio Claro). */
  theme?: ThemeId;
  /** Active profile name (e.g., "Liz", "André"). */
  profileName?: string;
  /** Active profile mascot choice (`PlayMascotId` or `"random"`). */
  mascotChoice?: MascotChoice;
  streak: number;
  completedLessons?: number;
  threeStarLessons?: number;
  onClose: () => void;
};

/**
 * Celebratory "Hora de descansar" summary modal adapted to all 3 DrumTrainner themes.
 * Reuses the active profile's real `<mascote>-animated` asset exclusively in the left header slot.
 */
export function Party({
  lines = [],
  events = [],
  stickers,
  unitsCatalog,
  theme = "infantil",
  profileName = "",
  mascotChoice = "random",
  streak,
  completedLessons = 0,
  threeStarLessons = 0,
  onClose,
}: PartyProps) {
  const starGradId = useId().replace(/:/g, "");
  const [resolvedMascot] = useState(() => resolveMascotForSession(mascotChoice));
  const activeMascot = mascotChoice === "random" ? resolvedMascot : mascotChoice;
  const mascotName = profileName.trim() || playMascotName(activeMascot);

  const [bouncingStickerId, setBouncingStickerId] = useState<string | null>(null);
  const [bouncingMascot, setBouncingMascot] = useState(false);
  const [toastText, setToastText] = useState<string | null>(null);
  const toastTimerRef = useRef<number>(0);
  const bounceTimerRef = useRef<number>(0);
  const mascotTimerRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      window.clearTimeout(toastTimerRef.current);
      window.clearTimeout(bounceTimerRef.current);
      window.clearTimeout(mascotTimerRef.current);
    };
  }, []);

  const summary = useMemo(
    () =>
      buildPartySummary({
        events,
        stickers,
        lines,
        unitsCatalog,
        streak,
        completedLessons,
        threeStarLessons,
      }),
    [completedLessons, events, lines, stickers, streak, threeStarLessons, unitsCatalog],
  );

  const showToast = useCallback((message: string) => {
    setToastText(message);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastText(null);
    }, 2800);
  }, []);

  const handleStickerClick = useCallback(
    (item: PartyStickerItem) => {
      setBouncingStickerId(null);
      window.clearTimeout(bounceTimerRef.current);
      queueMicrotask(() => setBouncingStickerId(item.id));
      bounceTimerRef.current = window.setTimeout(() => setBouncingStickerId(null), 460);
      showToast(`🏅 ${item.phrase}`);
    },
    [showToast],
  );

  const handleMascotClick = useCallback(() => {
    setBouncingMascot(false);
    window.clearTimeout(mascotTimerRef.current);
    queueMicrotask(() => setBouncingMascot(true));
    mascotTimerRef.current = window.setTimeout(() => setBouncingMascot(false), 460);
    showToast(`🤘 ${mascotName} arrasou na bateria hoje!`);
  }, [mascotName, showToast]);

  return (
    <PartyView
      theme={theme}
      profileName={profileName}
      activeMascot={activeMascot}
      summary={summary}
      starGradId={starGradId}
      bouncingMascot={bouncingMascot}
      bouncingStickerId={bouncingStickerId}
      toastText={toastText}
      onMascotClick={handleMascotClick}
      onStickerClick={handleStickerClick}
      onClose={onClose}
    />
  );
}

type PartyViewProps = {
  theme: ThemeId;
  profileName: string;
  activeMascot: ReturnType<typeof resolveMascotForSession>;
  summary: ReturnType<typeof buildPartySummary>;
  starGradId: string;
  bouncingMascot: boolean;
  bouncingStickerId: string | null;
  toastText: string | null;
  onMascotClick: () => void;
  onStickerClick: (item: PartyStickerItem) => void;
  onClose: () => void;
};

/** Pure presentational view of the Rest/Party screen (directly testable without DOM). */
export function PartyView({
  theme,
  profileName,
  activeMascot,
  summary,
  starGradId,
  bouncingMascot,
  bouncingStickerId,
  toastText,
  onMascotClick,
  onStickerClick,
  onClose,
}: PartyViewProps) {
  const isKids = theme === "infantil";
  const isDark = theme === "escuro";
  const subtitle = profileName.trim()
    ? `Você praticou muito bem hoje, ${profileName.trim()}!`
    : "Você praticou muito bem hoje!";

  return (
    <div className="party-screen" data-screen="learn-party" data-theme={theme}>
      {/* Background accents strictly scoped per theme */}
      {!isKids ? <div className="party-studio-grid" aria-hidden="true" /> : null}

      {isKids ? (
        <div className="party-kids-decor" aria-hidden="true">
          <svg className="party-flags-left" viewBox="0 0 260 95" fill="none">
            <path d="M-8 38 Q120 65 255 -4" stroke="#ffffff" strokeWidth="2.5" opacity="0.85" />
            <polygon points="10,41 44,47 22,76" fill="#fb7185" />
            <polygon points="52,48 86,51 67,82" fill="#facc15" />
            <polygon points="94,50 128,48 113,80" fill="#34d399" />
            <polygon points="136,46 168,39 158,72" fill="#a855f7" />
            <polygon points="176,36 208,24 202,58" fill="#38bdf8" />
          </svg>
          <svg className="party-flags-right" viewBox="0 0 260 95" fill="none">
            <path d="M268 38 Q140 65 5 -4" stroke="#ffffff" strokeWidth="2.5" opacity="0.85" />
            <polygon points="250,41 216,47 238,76" fill="#a855f7" />
            <polygon points="208,48 174,51 193,82" fill="#fb7185" />
            <polygon points="166,50 132,48 147,80" fill="#facc15" />
            <polygon points="124,46 92,39 102,72" fill="#34d399" />
            <polygon points="84,36 52,24 58,58" fill="#38bdf8" />
          </svg>

          <svg className="party-cloud is-tr" viewBox="0 0 160 80" fill="#ffffff">
            <circle cx="52" cy="48" r="22" />
            <circle cx="80" cy="36" r="28" />
            <circle cx="110" cy="48" r="20" />
            <rect x="46" y="48" width="68" height="22" rx="11" />
          </svg>
          <svg className="party-cloud is-bl" viewBox="0 0 200 90" fill="#ffffff">
            <circle cx="55" cy="56" r="26" />
            <circle cx="95" cy="40" r="34" />
            <circle cx="140" cy="54" r="26" />
            <rect x="48" y="54" width="98" height="28" rx="14" />
          </svg>
          <svg className="party-cloud is-br" viewBox="0 0 200 90" fill="#ffffff">
            <circle cx="60" cy="56" r="24" />
            <circle cx="102" cy="42" r="32" />
            <circle cx="142" cy="56" r="24" />
            <rect x="52" y="54" width="94" height="26" rx="13" />
          </svg>

          <span className="party-ambient-note is-1">🎵</span>
          <span className="party-ambient-note is-2">⭐</span>
          <span className="party-ambient-note is-3">🎶</span>
          <span className="party-ambient-note is-4">✨</span>
        </div>
      ) : null}

      {isDark ? (
        <div className="party-dark-eq" aria-hidden="true">
          {DARK_EQ_HEIGHTS.map((height, idx) => (
            <div
              key={idx}
              className="party-eq-bar"
              style={
                {
                  height: `${height}px`,
                  "--dur": `${(2.0 + (idx % 5) * 0.35).toFixed(2)}s`,
                  "--del": `${(idx * 0.12).toFixed(2)}s`,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      ) : null}

      <div className="party-shell">
        {/* Header: Left `<mascote>-animated` slot + Center Title + Clean Right Slot (NO mascot on right) */}
        <header className="party-header">
          <div className="party-mascot-col">
            <button
              type="button"
              className={`party-mascot-btn${bouncingMascot ? " is-bouncing" : ""}`}
              data-component="mascote-animated"
              data-slot="left"
              data-mascot={activeMascot}
              data-mood="animated"
              aria-label={playMascotLabel(activeMascot, "animated")}
              onClick={onMascotClick}
            >
              {isKids ? (
                <svg className="party-mascot-cloud" viewBox="0 0 180 56" fill="#ffffff" aria-hidden="true">
                  <circle cx="52" cy="30" r="18" />
                  <circle cx="90" cy="24" r="24" />
                  <circle cx="128" cy="30" r="18" />
                  <rect x="44" y="28" width="92" height="22" rx="11" />
                </svg>
              ) : (
                <span className="party-mascot-halo" aria-hidden="true" />
              )}
              <img
                className="party-mascot-img"
                src={playMascotArt(activeMascot, "animated")}
                alt={playMascotLabel(activeMascot, "animated")}
                draggable={false}
              />
            </button>
          </div>

          <div className="party-title-col">
            <h1 className="party-title">{isKids ? "HORA DE DESCANSAR!" : "Hora de descansar"}</h1>
            <div className="party-subtitle-wrap">
              {isKids ? (
                <div className="party-kids-ribbon">
                  <span aria-hidden="true">⭐</span>
                  <span>{subtitle}</span>
                  <span aria-hidden="true">⭐</span>
                </div>
              ) : (
                <p className="party-studio-subtitle">{subtitle}</p>
              )}
            </div>
          </div>

          {/* Right slot intentionally clean — only delicate ambient stars/notes in Kids theme */}
          <div className="party-right-slot" data-slot="right" aria-hidden="true">
            {isKids ? (
              <>
                <span className="party-right-sparkle">✨</span>
                <span className="party-right-note">🎶</span>
              </>
            ) : null}
          </div>
        </header>

        {/* Main Card with Top-Center Streak Pill */}
        <div className="party-card-wrap">
          <div className="party-streak-anchor">
            <div className="party-streak-pill" data-testid="party-streak-pill">
              <span aria-hidden="true">🔥</span>
              <span>{summary.streakLabel}</span>
            </div>
          </div>

          <div className="party-card-frame">
            <section className="party-card-inner" aria-label="Resumo da prática de hoje">
              {/* 1. Compact Top Summary + 3 Golden Stars */}
              <div className="party-summary-head">
                <div className="party-headline">{summary.headline}</div>

                <div className="party-stars-row" aria-label={`${summary.stars} de 3 estrelas`}>
                  {[0, 1, 2].map((index) => {
                    const filled = index < summary.stars;
                    const grad = `url(#${starGradId}-${index})`;
                    const fill = filled ? grad : isDark ? "#1e293b" : "#e2e8f0";
                    const stroke = filled ? "#b45309" : isDark ? "#334155" : "#cbd5e1";
                    return (
                      <svg
                        key={index}
                        viewBox="0 0 48 48"
                        className={`party-star-svg${index === 1 ? " is-center" : ""}${filled ? " is-lit" : ""}`}
                        style={filled ? { animationDelay: `${index * 0.18}s` } : undefined}
                        aria-hidden="true"
                      >
                        <defs>
                          <linearGradient id={`${starGradId}-${index}`} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#fef08a" />
                            <stop offset="55%" stopColor="#facc15" />
                            <stop offset="100%" stopColor="#f59e0b" />
                          </linearGradient>
                        </defs>
                        <path
                          d="M24 4 L29.8 16.2 L43.2 18 L33.4 27.4 L35.8 40.8 L24 34.4 L12.2 40.8 L14.6 27.4 L4.8 18 L18.2 16.2 Z"
                          fill={fill}
                          stroke={stroke}
                          strokeWidth="2.2"
                          strokeLinejoin="round"
                        />
                      </svg>
                    );
                  })}
                </div>

                <p className="party-subtext">{summary.subtext}</p>

                {!isKids ? (
                  <div className="party-metrics-row">
                    {summary.studioMetrics.map((metric) => (
                      <span key={metric} className="party-metric-pill">
                        {metric}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="party-divider" aria-hidden="true" />

              {/* 2. Stickers Album Grid */}
              <div className="party-stickers-section">
                <h2 className="party-section-title">Álbum de Adesivos Ganhos Hoje! 🎨</h2>

                {summary.stickerGridLayout === "empty" ? (
                  <div className="party-empty-stickers" data-testid="party-empty-stickers">
                    <p>
                      🥁 Treino rápido concluído! Na próxima sessão, complete uma lição para ganhar novos adesivos no álbum.
                    </p>
                  </div>
                ) : (
                  <div
                    className={`party-stickers-grid is-${summary.stickerGridLayout}`}
                    data-testid="party-stickers-grid"
                  >
                    {summary.stickers.map((item) => {
                      const cardStyle: React.CSSProperties = isDark
                        ? {
                            background: "rgba(15, 23, 42, 0.72)",
                            border: `1.5px solid ${item.darkBorder}`,
                          }
                        : theme === "claro"
                          ? {
                              background: item.pastel,
                              border: `1.5px solid ${item.border}66`,
                            }
                          : {
                              background: item.pastel,
                              border: `2px solid ${item.border}`,
                            };
                      return (
                        <button
                          key={item.id}
                          type="button"
                          className={`party-sticker-card${bouncingStickerId === item.id ? " is-bouncing" : ""}`}
                          style={cardStyle}
                          aria-label={`${item.shortLabel}: ${item.phrase}`}
                          onClick={() => onStickerClick(item)}
                        >
                          <span className="party-sticker-icon">
                            <PartyStickerIcon kind={item.icon} size={36} />
                          </span>
                          <span className="party-sticker-pill" style={{ background: item.pill }}>
                            {item.shortLabel}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 3. Unlocked Units (hidden when empty) */}
              {summary.units.length > 0 ? (
                <div className="party-units-section" data-testid="party-units-section">
                  <h2 className="party-section-title">Novas Unidades Desbloqueadas! 🚀</h2>
                  <div
                    className={`party-units-grid ${summary.units.length === 1 ? "is-single" : "is-multi"}`}
                  >
                    {summary.units.map((unit) => {
                      const unitStyle: React.CSSProperties = isKids
                        ? { background: unit.kidsGrad }
                        : isDark
                          ? { border: `1.5px solid ${unit.darkBorder}` }
                          : { border: `1.5px solid ${unit.lightAccent}38` };
                      return (
                        <div key={unit.unitId} className={`party-unit-card is-${theme}`} style={unitStyle}>
                          <div className="party-unit-icon">
                            <PartyStickerIcon kind={unit.icon} size={34} />
                          </div>
                          <div className="party-unit-copy">
                            <div
                              className="party-unit-title"
                              style={theme === "claro" ? { color: unit.lightAccent } : undefined}
                            >
                              {unit.title}
                            </div>
                            <div className="party-unit-desc">{unit.description}</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </section>
          </div>
        </div>

        {/* Footer Primary CTA: FECHAR (>= 52px height) */}
        <footer className="party-footer">
          <button
            type="button"
            className={`party-close-btn is-${theme}`}
            data-testid="party-close-btn"
            onClick={onClose}
          >
            {isKids ? <span aria-hidden="true">🥢</span> : null}
            <span>{COPY.trail.close}</span>
            {isKids ? <span aria-hidden="true">🥢</span> : null}
          </button>
        </footer>
      </div>

      {toastText ? (
        <div className="party-toast" role="status" aria-live="polite">
          {toastText}
        </div>
      ) : null}
    </div>
  );
}
