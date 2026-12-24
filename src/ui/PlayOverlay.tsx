import type { CSSProperties } from "react";
import type { HudSnapshot } from "../engine/GameEngine";
import type { PerspectiveHudPlacement, PerspectiveHudSlot } from "../layout/perspectiveHudSlot";
import type { ExperienceMode, ThemeId } from "../theme/themes";
import { playMascotArt, playMascotLabel } from "./mascot/art";
import { meterZone, type MascotExpression, type PlayMascotId } from "./mascot/mood";
import { formatHudScore, hudFeedback } from "./hudFeedback";

export function PlayOverlay({
  hud,
  pro,
  anchor,
  experienceMode = "adult",
  theme,
  mascot,
  expression,
  meter,
  hideCombo = false,
  hudMode,
}: {
  hud: HudSnapshot;
  pro: boolean;
  anchor: "spread" | "left" | "right";
  experienceMode?: ExperienceMode;
  theme: ThemeId;
  /** Infantil play mascot. Null hides it. The face follows the meter. */
  mascot: PlayMascotId | null;
  expression: MascotExpression;
  /** Same 0–100 meter as the mascot face. Fills the combo bar. */
  meter: number;
  /** True when combo/score/meter are already shown in the proportional PerspectiveMascotHud. */
  hideCombo?: boolean;
  /** Active placement mode from `computePerspectiveHudSlot` ("perspective-corner" | "edge-dock"). */
  hudMode?: PerspectiveHudPlacement;
}) {
  const feedback = hudFeedback({
    judgment: hud.judgment,
    judgmentClass: hud.judgmentClass,
    pro,
    experienceMode,
    theme,
    msText: hud.msText,
  });
  const showMascot = mascot != null;
  const playful = experienceMode === "kids";
  const stackHud = showMascot && playful;
  const needle = ((hud.timingGauge + 1) / 2) * 76;
  const wordKey = feedback.word ? `${feedback.word}-${hud.perfect}-${hud.good}-${hud.miss}` : "idle";
  return (
    <div
      className={`play-overlay is-${anchor}${playful ? " is-playful" : ""}${showMascot ? " has-mascot" : ""}`}
      data-hud-mode={hudMode}
      aria-live="polite"
    >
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
      {(stackHud || hideCombo) && !pro ? null : (
      <div className="combo-card">
        {stackHud || hideCombo ? null : playful ? (
          <span className="combo-play">{hud.combo}x COMBO!</span>
        ) : (
          <span className="score-num">{formatHudScore(hud.score)}</span>
        )}
        {stackHud || hideCombo ? null : playful ? (
          <span className="score-quiet">{formatHudScore(hud.score)}</span>
        ) : (
          <span className="combo-sub">{hud.combo}×</span>
        )}
        {stackHud || hideCombo ? null : (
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
          <span className="pro-stat-acc">{hud.accuracy}%</span>
          <span className="pro-stat is-perfect" title="Perfeito">
            <small>P</small> {hud.perfect}
          </span>
          <span className="pro-stat is-good" title="Bom">
            <small>B</small> {hud.good}
          </span>
          <span className="pro-stat is-miss" title="Errou">
            <small>E</small> {hud.miss}
          </span>
          <span>{hud.msText}</span>
          <span className="pro-section">{hud.nextSection.current}</span>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Proportional P3 Mascot + Meter + Combo/Score HUD placed analytically inside the free upper
 * triangle beside the slanted 3D highway trapezoid (`computePerspectiveHudSlot`).
 * Scales fluidly via `container-type: inline-size` + `cqi` without compressing or shifting P0.
 */
export function PerspectiveMascotHud({
  id,
  expression,
  meter,
  combo,
  score,
  slot,
}: {
  id: PlayMascotId;
  expression: MascotExpression;
  meter: number;
  combo: number;
  score: number;
  slot: PerspectiveHudSlot;
}) {
  return (
    <aside
      className="perspective-hud"
      data-side={slot.side}
      style={
        {
          left: `${slot.left}px`,
          top: `${slot.top}px`,
          width: `${slot.width}px`,
          "--hud-size": `${slot.width}px`,
        } as CSSProperties
      }
      aria-label="Mascote e pontuação"
    >
      <StageMascot id={id} expression={expression} />
      <div className="perspective-hud-footer">
        <span className="song-progress" data-zone={meterZone(meter)} aria-hidden="true">
          <span style={{ width: `${meter}%` }} />
        </span>
        <span className="combo-play">{combo}x COMBO!</span>
        <span className="score-quiet">{formatHudScore(score)}</span>
      </div>
    </aside>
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
