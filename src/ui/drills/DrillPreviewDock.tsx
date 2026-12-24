import { getThemeById, type ExperienceMode, type ThemeId } from "../../theme/themes";
import type { DrillItem } from "./drillsModel";
import "./drills-dock.css";

/**
 * Conditional floating audio preview bar.
 * Hidden by default — renders only while a drill is actively playing via "Ouvir".
 */
export function DrillPreviewDock({
  drill,
  bpm,
  activeBeat,
  experienceMode = "adult",
  theme,
  onBpmChange,
  onStop,
  onOpenTrainer,
}: {
  drill: DrillItem | null;
  bpm: number;
  activeBeat: number;
  experienceMode?: ExperienceMode;
  theme: ThemeId;
  onBpmChange: (nextBpm: number) => void;
  onStop: () => void;
  onOpenTrainer: (drill: DrillItem, bpm: number) => void;
}) {
  if (!drill) return null;

  const themeDef = getThemeById(theme);
  const isKids = experienceMode === "kids";
  const isDark = themeDef.colorScheme === "dark";
  const beatCount = Math.max(3, Math.min(6, Math.round(drill.quarters)));

  return (
    <div className="drill-dock-wrap" role="region" aria-label="Prévia de áudio do treino">
      <div className={`drill-dock${isKids ? " is-kids" : isDark ? " is-dark" : " is-light"}`}>
        <div className="drill-dock-left">
          <div className="drill-dock-bars" aria-hidden="true">
            {Array.from({ length: beatCount }, (_, idx) => (
              <span key={idx} className={`drill-dock-bar${activeBeat === idx ? " is-hot" : ""}`} />
            ))}
          </div>
          <div className="drill-dock-info">
            <div className="drill-dock-title">{drill.title}</div>
            <div className="drill-dock-sub">
              Ouvindo em loop • {drill.meterLabel}
            </div>
          </div>
        </div>

        <div className="drill-dock-actions">
          <div className="drill-dock-bpm" role="group" aria-label="Ajustar BPM da prévia">
            <button
              type="button"
              aria-label="Diminuir BPM"
              onClick={() => onBpmChange(Math.max(45, bpm - 5))}
            >
              −
            </button>
            <span>{bpm} BPM</span>
            <button
              type="button"
              aria-label="Aumentar BPM"
              onClick={() => onBpmChange(Math.min(180, bpm + 5))}
            >
              +
            </button>
          </div>

          <button type="button" className="drill-dock-stop" onClick={onStop}>
            Parar
          </button>

          <button
            type="button"
            className="drill-dock-open"
            onClick={() => onOpenTrainer(drill, bpm)}
          >
            <span>Treinar em Tela Cheia</span>
            <span aria-hidden="true">⤢</span>
          </button>
        </div>
      </div>
    </div>
  );
}
