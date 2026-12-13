import type { HudSnapshot } from "../engine/GameEngine";

export function PlayOverlay({
  hud,
  pro,
  anchor,
}: {
  hud: HudSnapshot;
  pro: boolean;
  anchor: "spread" | "left" | "right";
}) {
  const word = hud.judgment !== "—" ? `${hud.judgment}!` : "";
  const needle = ((hud.timingGauge + 1) / 2) * 76;
  return (
    <div className={`play-overlay is-${anchor}`} aria-live="polite">
      <div className="combo-card">
        <span className="combo-num">{hud.combo}</span>
        {pro ? (
          <span className="combo-meta">
            {hud.mult}× · {hud.score}
          </span>
        ) : (
          <span className="combo-pips" data-mult={hud.mult} />
        )}
      </div>
      <div key={word ? `${word}-${hud.perfect}-${hud.good}-${hud.miss}` : "idle"} className={`judgment-pop ${hud.judgmentClass}${word ? "" : " is-idle"}`}>
        {word}
      </div>
      <div className="timing-gauge" aria-hidden="true">
        <span className="timing-needle" style={{ transform: `translateX(${needle}px)` }} />
      </div>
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
