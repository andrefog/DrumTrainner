import {
  EXTRA_STAGE_ADULT_SONG,
  EXTRA_STAGE_BPM,
  EXTRA_STAGE_KIDS_SONG,
  EXTRA_STAGE_TITLE,
  FINAL_BOSS_ADULT_SONG,
  FINAL_BOSS_BPM,
  FINAL_BOSS_KIDS_SONG,
  FINAL_BOSS_TITLE,
} from "../score/finalBoss";
import { getThemeById, type ExperienceMode, type ThemeId } from "../theme/themes";
import "./finalBoss.css";

export function FinalBossCard({
  theme,
  experienceMode,
  stage = "final-boss",
  variant = "banner",
  bestStars = 0,
  bestAccuracy = 0,
  onLaunch,
}: {
  theme: ThemeId;
  experienceMode?: ExperienceMode;
  stage?: "final-boss" | "extra-stage";
  variant?: "banner" | "roadmap-node";
  bestStars?: number;
  bestAccuracy?: number;
  onLaunch: () => void;
}) {
  const themeDef = getThemeById(theme);
  const isKids = (experienceMode ?? (themeDef.category === "kids" ? "kids" : "adult")) === "kids";
  const isKidsVisual = themeDef.category === "kids";
  const isExtra = stage === "extra-stage";
  const song = isExtra
    ? isKids
      ? EXTRA_STAGE_KIDS_SONG
      : EXTRA_STAGE_ADULT_SONG
    : isKids
      ? FINAL_BOSS_KIDS_SONG
      : FINAL_BOSS_ADULT_SONG;
  const title = isExtra ? EXTRA_STAGE_TITLE : FINAL_BOSS_TITLE;
  const bpm = isExtra ? EXTRA_STAGE_BPM : FINAL_BOSS_BPM;
  const sectionCount = song.sections?.length ?? 0;

  return (
    <article
      className={`fb-card is-scheme-${themeDef.colorScheme}${isKidsVisual ? " is-kids-visual" : ""} is-${variant}${isExtra ? " is-extra-stage" : ""}`}
      data-final-boss={isExtra ? undefined : "1"}
      data-extra-stage={isExtra ? "1" : undefined}
    >
      <div className="fb-head">
        <span className={`fb-badge${isExtra ? " is-extra" : ""}`}>
          <span aria-hidden="true">{isExtra ? "⚡" : "👑"}</span>
          <span>{isExtra ? "EXTRA STAGE" : "FINAL BOSS"}</span>
        </span>
        <span className="fb-tag">{isKids ? "Versão Kids • Drumless" : `${bpm} BPM • Drumless`}</span>
      </div>

      <div className="fb-body">
        <div className="fb-copy">
          <h3 className="fb-title">{title}</h3>
          <p className="fb-desc">
            {isExtra
              ? isKids
                ? "Fase secreta desbloqueada! Desafio relâmpago de rock com solo de abertura!"
                : `Fase secreta desbloqueada por 100% Perfeito! ${sectionCount} seções técnicas com solo de abertura e áudio drumless.`
              : isKids
                ? "Desafio final com banda de rock de verdade! Grooves, viradas nos toms e solo no final."
                : `Desafio final completo com áudio drumless, ${sectionCount} seções e manulação R/L otimizada. Faça 100% Perfeito para desbloquear um segredo!`}
          </p>
          <div className="fb-meta">
            <span>🎸 Banda sem bateria</span>
            <span>⚡ {bpm} BPM</span>
            {bestStars > 0 ? (
              <span>
                {"★".repeat(bestStars)}
                {bestAccuracy > 0 ? ` • ${bestAccuracy}%` : ""}
              </span>
            ) : (
              <span>🥁 {song.notes.length} notas</span>
            )}
          </div>
        </div>

        <button
          type="button"
          className={`fb-cta${isExtra ? " is-extra" : ""}`}
          onClick={onLaunch}
          aria-label={isExtra ? `Jogar Extra Stage: ${title}` : `Enfrentar Final Boss: ${title}`}
        >
          <span aria-hidden="true">{isExtra ? "⚡" : "🔥"}</span>
          <span>
            {isExtra
              ? isKids
                ? "Tocar Extra Stage!"
                : "Jogar Extra Stage"
              : isKids
                ? "Tocar Final Boss!"
                : "Enfrentar Final Boss"}
          </span>
        </button>
      </div>
    </article>
  );
}
