import { getThemeById, type ExperienceMode, type ThemeId } from "../theme/themes";

export type HudFeedback = {
  word: string;
  tone: string;
  /** Last-hit offset, such as "+12 ms". Empty when the theme hides it. */
  offset: string;
};

const scoreFormat = new Intl.NumberFormat("pt-BR");

export function formatHudScore(score: number): string {
  return scoreFormat.format(Math.round(score));
}

export function songProgressRatio(positionSec: number, durationSec: number): number {
  if (!(durationSec > 0)) return 0;
  const ratio = positionSec / durationSec;
  if (!Number.isFinite(ratio)) return 0;
  return Math.min(1, Math.max(0, ratio));
}

/**
 * On-screen words for a hit. Scoring text stays technical;
 * a child outside Pro mode sees "Ops!" instead of "ERRO!".
 */
export function hudFeedback(input: {
  judgment: string;
  judgmentClass: string;
  pro: boolean;
  experienceMode?: ExperienceMode;
  theme: ThemeId;
  msText: string;
}): HudFeedback {
  const idle = input.judgment === "—" || input.judgmentClass === "";
  if (idle) return { word: "", tone: "", offset: "" };

  const miss = input.judgmentClass === "miss";
  const gentleMiss = miss && !input.pro;
  const word = gentleMiss ? "Ops!" : `${input.judgment}!`;
  const tone = gentleMiss ? "oops" : input.judgmentClass;
  const isKidsMode =
    input.experienceMode !== undefined
      ? input.experienceMode === "kids"
      : getThemeById(input.theme).category === "kids";
  const showOffset = !gentleMiss && (input.pro || !isKidsMode);
  return {
    word,
    tone,
    offset: showOffset ? input.msText.replace(/^Δ\s*/, "") : "",
  };
}
