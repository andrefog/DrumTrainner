import type { CSSProperties } from "react";
import type { HudSnapshot } from "../engine/GameEngine";
import type { PerspectiveHudPlacement, PerspectiveHudSlot } from "../layout/perspectiveHudSlot";
import type { ExperienceMode, ThemeId } from "../theme/themes";
import { playMascotArt, playMascotLabel } from "./mascot/art";
import { meterZone, type MascotExpression, type PlayMascotId } from "./mascot/mood";
import { formatHudScore, hudFeedback } from "./hudFeedback";

function ProTelemetryBlock({ hud }: { hud: HudSnapshot }) {
  const needle = ((hud.timingGauge + 1) / 2) * 76;
  return (
    <div className="hud-telemetry" data-hud-block="telemetry">
      <div className="timing-gauge" aria-hidden="true">
        <span className="timing-needle" style={{ transform: `translateX(${needle}px)` }} />
      </div>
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
        {hud.nextSection.current ? <span className="pro-section">{hud.nextSection.current}</span> : null}
      </div>
    </div>
  );
}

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
  /** Play mascot. Null hides it. The face follows the meter. */
  mascot: PlayMascotId | null;
  expression: MascotExpression;
  /** Same 0–100 meter as the mascot face. Fills the combo bar. */
  meter: number;
  /** True when combo/score/meter/telemetry are already shown in PerspectiveMascotHud. */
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
  const wordKey = feedback.word ? `${feedback.word}-${hud.perfect}-${hud.good}-${hud.miss}` : "idle";
  return (
    <div
      className={`play-overlay is-${anchor}${playful ? " is-playful" : ""}${showMascot ? " has-mascot" : ""}`}
      data-hud-mode={hudMode}
      aria-live="polite"
    >
      {hideCombo ? null : stackHud ? (
        <div className="mascot-stack">
          <StageMascot id={mascot} expression={expression} />
          <div className="mascot-stack-combo" data-hud-block="combo">
            <span className="song-progress" data-zone={meterZone(meter)} aria-hidden="true">
              <span style={{ width: `${meter}%` }} />
            </span>
            <span className="combo-play">{hud.combo}x COMBO!</span>
            <span className="score-quiet">{formatHudScore(hud.score)}</span>
          </div>
          {pro ? <ProTelemetryBlock hud={hud} /> : null}
        </div>
      ) : (
        <div className="hud-corner-stack">
          {showMascot ? <StageMascot id={mascot} expression={expression} /> : null}
          <div className="combo-card" data-hud-block="combo">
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
            <span className="song-progress" data-zone={meterZone(meter)} aria-hidden="true">
              <span style={{ width: `${meter}%` }} />
            </span>
            {pro ? (
              <span className="combo-meta">
                {hud.mult}× · {formatHudScore(hud.score)}
              </span>
            ) : null}
          </div>
          {pro ? <ProTelemetryBlock hud={hud} /> : null}
        </div>
      )}
      <div key={wordKey} className={`judgment-pop ${feedback.tone}${feedback.word ? "" : " is-idle"}`}>
        {feedback.offset ? <span className="hit-offset">{feedback.offset}</span> : null}
        {feedback.word ? <span className="hit-word">{feedback.word}</span> : null}
      </div>
      <div
        className={`band-follower-pill${hud.playing && hud.bandFollower?.active ? " is-visible" : ""}`}
        data-band-follower={hud.bandFollower?.active ? "active" : "idle"}
        role="status"
        aria-live="polite"
      >
        {hud.playing && hud.bandFollower?.active ? hud.bandFollower.label : ""}
      </div>
    </div>
  );
}

/**
 * Proportional P3 Mascot + Meter + Combo/Score (+ optional Pro Telemetry below Combo) HUD
 * placed analytically inside the free upper triangle beside the slanted 3D highway trapezoid
 * (`computePerspectiveHudSlot`). Mascot sits behind combo/telemetry via z-index so numbers
 * are never obscured.
 */
export function PerspectiveMascotHud({
  id,
  expression,
  meter,
  combo,
  score,
  slot,
  pro = false,
  hud,
}: {
  id: PlayMascotId;
  expression: MascotExpression;
  meter: number;
  combo: number;
  score: number;
  slot: PerspectiveHudSlot;
  pro?: boolean;
  hud?: HudSnapshot;
}) {
  return (
    <aside
      className={`perspective-hud${pro ? " is-pro" : ""}`}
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
      <div className="perspective-hud-footer" data-hud-block="combo">
        <span className="song-progress" data-zone={meterZone(meter)} aria-hidden="true">
          <span style={{ width: `${meter}%` }} />
        </span>
        <span className="combo-play">{combo}x COMBO!</span>
        <span className="score-quiet">
          {pro && hud ? `${hud.mult}× · ${formatHudScore(score)}` : formatHudScore(score)}
        </span>
      </div>
      {pro && hud ? <ProTelemetryBlock hud={hud} /> : null}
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
