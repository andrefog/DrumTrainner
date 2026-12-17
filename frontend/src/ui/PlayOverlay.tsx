import type { HudSnapshot } from "../engine/GameEngine";
import type { ThemeId } from "../theme/themes";
import { playMascotArt, playMascotLabel } from "./mascot/art";
import { meterZone, type MascotExpression, type PlayMascotId } from "./mascot/mood";
import { formatHudScore, hudFeedback } from "./hudFeedback";

export function PlayOverlay({
  hud,
  pro,
  anchor,
  theme,
  mascot,
  expression,
  meter,
}: {
  hud: HudSnapshot;
  pro: boolean;
  anchor: "spread" | "left" | "right";
  theme: ThemeId;
  /** Infantil play mascot. Null hides it. The face follows the meter. */
  mascot: PlayMascotId | null;
  expression: MascotExpression;
  /** Same 0–100 meter as the mascot face. Fills the combo bar. */
  meter: number;
}) {
  const feedback = hudFeedback({
    judgment: hud.judgment,
    judgmentClass: hud.judgmentClass,
    pro,
    theme,
    msText: hud.msText,
  });
  const showMascot = mascot != null;
  const playful = theme === "infantil";
  const stackHud = showMascot && playful;
  const needle = ((hud.timingGauge + 1) / 2) * 76;
  const wordKey = feedback.word ? `${feedback.word}-${hud.perfect}-${hud.good}-${hud.miss}` : "idle";
  return (
    <div className={`play-overlay is-${anchor}${playful ? " is-playful" : ""}${showMascot ? " has-mascot" : ""}`} aria-live="polite">
      {stackHud ? (
        <div className="mascot-stack">
          <StageMascot id={mascot} expression={expression} />
          <span className="song-progress" data-zone={meterZone(meter)} aria-hidden="true">
            <span style={{ width: `${meter}%` }} />
          </span>
          <span className="combo-play">{hud.combo}x COMBO!</span>
          <span className="score-quiet">{formatHudScore(hud.score)}</span>
        </div>
      ) : showMascot ? (
        <StageMascot id={mascot} expression={expression} />
      ) : null}
      {stackHud && !pro ? null : (
      <div className="combo-card">
        {stackHud ? null : playful ? (
          <span className="combo-play">{hud.combo}x COMBO!</span>
        ) : (
          <span className="score-num">{formatHudScore(hud.score)}</span>
        )}
        {stackHud ? null : playful ? (
          <span className="score-quiet">{formatHudScore(hud.score)}</span>
        ) : (
          <span className="combo-sub">{hud.combo}×</span>
        )}
        {stackHud ? null : (
          <span className="song-progress" data-zone={meterZone(meter)} aria-hidden="true">
            <span style={{ width: `${meter}%` }} />
          </span>
        )}
        {pro ? (
          <span className="combo-meta">
            {hud.mult}× · {formatHudScore(hud.score)}
          </span>
        ) : null}
      </div>
      )}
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

function StageMascot({ id, expression }: { id: PlayMascotId; expression: MascotExpression }) {
  return (
    <div className="stage-mascot" data-mascot={id} data-expression={expression} role="img" aria-label={playMascotLabel(id, expression)}>
      <span className="mascot-halo" aria-hidden="true" />
      <span className="mascot-spark mascot-spark-a" aria-hidden="true" />
      <span className="mascot-spark mascot-spark-b" aria-hidden="true" />
      <span className="mascot-spark mascot-spark-c" aria-hidden="true" />
      <span className="mascot-frame">
        <img src={playMascotArt(id, expression)} alt="" draggable={false} />
      </span>
    </div>
  );
}
