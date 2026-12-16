import type { HudSnapshot } from "../engine/GameEngine";
import type { ThemeId } from "../theme/themes";
import { castById, type CountCharacterId } from "./countIn/cast";
import { useCastSheet } from "./countIn/useCastSheet";
import { formatHudScore, hudFeedback, songProgressRatio } from "./hudFeedback";

export function PlayOverlay({
  hud,
  pro,
  anchor,
  theme,
  character,
}: {
  hud: HudSnapshot;
  pro: boolean;
  anchor: "spread" | "left" | "right";
  theme: ThemeId;
  /** Count-in art, shown on the Infantil 3D stage. Null hides it. */
  character: CountCharacterId | null;
}) {
  const feedback = hudFeedback({
    judgment: hud.judgment,
    judgmentClass: hud.judgmentClass,
    pro,
    theme,
    msText: hud.msText,
  });
  const sheet = useCastSheet(character);
  const showMascot = character != null && sheet != null;
  const playful = theme === "infantil";
  const progress = Math.round(songProgressRatio(hud.positionSec, hud.durationSec) * 100);
  const needle = ((hud.timingGauge + 1) / 2) * 76;
  const wordKey = feedback.word ? `${feedback.word}-${hud.perfect}-${hud.good}-${hud.miss}` : "idle";
  return (
    <div className={`play-overlay is-${anchor}${playful ? " is-playful" : ""}${showMascot ? " has-mascot" : ""}`} aria-live="polite">
      {showMascot ? <StageMascot sheet={sheet} label={castById(character)?.aria ?? "Mascote"} /> : null}
      <div className="combo-card">
        {playful ? (
          <span className="combo-play">{hud.combo}x COMBO!</span>
        ) : (
          <span className="score-num">{formatHudScore(hud.score)}</span>
        )}
        {playful ? (
          <span className="score-quiet">{formatHudScore(hud.score)}</span>
        ) : (
          <span className="combo-sub">{hud.combo}×</span>
        )}
        <span className="song-progress" aria-hidden="true">
          <span style={{ width: `${progress}%` }} />
        </span>
        {pro ? (
          <span className="combo-meta">
            {hud.mult}× · {formatHudScore(hud.score)}
          </span>
        ) : null}
      </div>
      <div key={wordKey} className={`judgment-pop ${feedback.tone}${feedback.word ? "" : " is-idle"}`}>
        {feedback.offset ? <span className="hit-offset">{feedback.offset}</span> : null}
        {feedback.word ? <span className="hit-word">{feedback.word}</span> : null}
      </div>
      {pro ? (
        <div className="timing-gauge" aria-hidden="true">
          <span className="timing-needle" style={{ transform: `translateX(${needle}px)` }} />
        </div>
      ) : null}
      {pro ? (
        <div className="pro-stats">
          <span>{hud.accuracy}%</span>
          <span>{hud.perfect}</span>
          <span>{hud.good}</span>
          <span>{hud.miss}</span>
          <span>{hud.msText}</span>
          <span className="pro-section">{hud.nextSection.current}</span>
        </div>
      ) : null}
    </div>
  );
}

/** One still frame of the count-in sheet. No per-frame work. */
function StageMascot({ sheet, label }: { sheet: string; label: string }) {
  return (
    <div className="stage-mascot" role="img" aria-label={label}>
      <span className="mascot-halo" aria-hidden="true" />
      <span className="mascot-spark mascot-spark-a" aria-hidden="true" />
      <span className="mascot-spark mascot-spark-b" aria-hidden="true" />
      <span className="mascot-spark mascot-spark-c" aria-hidden="true" />
      <span className="mascot-frame">
        <img src={sheet} alt="" draggable={false} />
      </span>
    </div>
  );
}
