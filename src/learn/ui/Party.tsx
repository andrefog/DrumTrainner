import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { ThemeBackdrop } from "../../theme/ThemeBackdrop";
import {
  getThemeById,
  themeCssVariables,
  type ThemeDefinition,
  type ThemeId,
} from "../../theme/themes";
import { playMascotArt, playMascotLabel, playMascotName } from "../../ui/mascot/art";
import { resolveMascotForSession, type MascotChoice } from "../../ui/mascot/mood";
import { COPY } from "../copy";
import { CloseIcon } from "../../ui/toolIcons";
import type { RewardEvent } from "../rewards";
import type { Unit } from "../types";
import { buildPartySummary, type PartyStickerItem } from "./partyModel";
import { PartyStickerIcon } from "./PartyStickerIcons";
import "./party.css";

export type PartyProps = {
  /** Legacy reward lines (still supported when structured `events` are not supplied). */
  lines?: readonly string[];
  /** Structured reward events earned during the session. */
  events?: readonly RewardEvent[];
  /** Optional explicit sticker list override. */
  stickers?: readonly PartyStickerItem[];
  /** Curriculum units catalog used to resolve unlocked unit titles & descriptions. */
  unitsCatalog?: readonly Unit[];
  /** Active visual theme from `THEME_REGISTRY`. */
  theme?: ThemeId | string;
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
 * Celebratory "Hora de descansar" summary screen driven 100% by `ThemeDefinition` design tokens.
 * Reuses the active profile's real `<mascote>-animated` asset exclusively in the left header slot.
 */
export function Party({
  lines = [],
  events = [],
  stickers,
  unitsCatalog,
  theme = "kids-sky",
  profileName = "",
  mascotChoice = "random",
  streak,
  completedLessons = 0,
  threeStarLessons = 0,
  onClose,
}: PartyProps) {
  const starGradId = useId().replace(/:/g, "");
  const themeDef = getThemeById(theme);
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
      themeDef={themeDef}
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
  themeDef: ThemeDefinition;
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

/** Pure presentational view of the Rest/Party screen (token-driven, directly testable). */
export function PartyView({
  themeDef,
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
  const isKidsCategory = themeDef.category === "kids";
  const isDarkScheme = themeDef.colorScheme === "dark";
  const hasOutlinedTitle = Boolean(themeDef.text.titleStroke);
  const hasGradientTitle = !hasOutlinedTitle && themeDef.text.titleFill.startsWith("linear-gradient");
  const titleClass = hasOutlinedTitle
    ? "party-title is-outlined"
    : hasGradientTitle
      ? "party-title is-gradient"
      : "party-title";

  const subtitle = profileName.trim()
    ? `Você praticou muito bem hoje, ${profileName.trim()}!`
    : "Você praticou muito bem hoje!";

  const rootVars = themeCssVariables(themeDef) as React.CSSProperties;

  return (
    <div
      className="party-screen"
      data-screen="learn-party"
      data-theme={themeDef.id}
      data-theme-category={themeDef.category}
      data-color-scheme={themeDef.colorScheme}
      data-button-style={themeDef.shape.buttonStyle}
      data-backdrop={themeDef.decorations.backdropPattern}
      style={rootVars}
    >
      <ThemeBackdrop theme={themeDef} variant="celebration" showEqualizer />

      <div className="party-shell">
        {/* Header: Left `<mascote>-animated` slot + Center Title + Clean Right Slot */}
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
              {themeDef.decorations.mascotFrameStyle === "cloud-bubble" ? (
                <svg className="party-mascot-cloud" viewBox="0 0 180 56" fill="#ffffff" aria-hidden="true">
                  <circle cx="52" cy="30" r="18" />
                  <circle cx="90" cy="24" r="24" />
                  <circle cx="128" cy="30" r="18" />
                  <rect x="44" y="28" width="92" height="22" rx="11" />
                </svg>
              ) : (
                <span
                  className={`party-mascot-halo is-${themeDef.decorations.mascotFrameStyle}`}
                  aria-hidden="true"
                />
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
            <h1 className={titleClass}>{isKidsCategory ? "HORA DE DESCANSAR!" : "Hora de descansar"}</h1>
            <div className="party-subtitle-wrap">
              {isKidsCategory ? (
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

          {/* Right slot intentionally clean — only delicate ambient sparkles/notes for kids themes */}
          <div className="party-right-slot" data-slot="right" aria-hidden="true">
            {isKidsCategory ? (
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
                    const fill = filled ? grad : isDarkScheme ? "#1e293b" : "#e2e8f0";
                    const stroke = filled ? "#b45309" : isDarkScheme ? "#334155" : "#cbd5e1";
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

                {!isKidsCategory ? (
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
                      const cardStyle: React.CSSProperties = isDarkScheme
                        ? {
                            background: "rgba(15, 23, 42, 0.72)",
                            border: `1.5px solid ${item.darkBorder}`,
                          }
                        : {
                            background: item.pastel,
                            border: isKidsCategory
                              ? `2px solid ${item.border}`
                              : `1.5px solid ${item.border}66`,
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
                      const unitStyle: React.CSSProperties = isKidsCategory
                        ? { background: unit.kidsGrad }
                        : isDarkScheme
                          ? { border: `1.5px solid ${unit.darkBorder}` }
                          : { border: `1.5px solid ${unit.lightAccent}38` };
                      return (
                        <div
                          key={unit.unitId}
                          className={`party-unit-card is-${themeDef.category} is-${themeDef.colorScheme}`}
                          style={unitStyle}
                        >
                          <div className="party-unit-icon">
                            <PartyStickerIcon kind={unit.icon} size={34} />
                          </div>
                          <div className="party-unit-copy">
                            <div
                              className="party-unit-title"
                              style={
                                !isKidsCategory && !isDarkScheme
                                  ? { color: unit.lightAccent }
                                  : undefined
                              }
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
            className={`party-close-btn is-${themeDef.shape.buttonStyle}`}
            data-testid="party-close-btn"
            onClick={onClose}
            aria-label={COPY.trail.close}
            title={COPY.trail.close}
          >
            <CloseIcon />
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
