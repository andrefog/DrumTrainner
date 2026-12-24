import type { SessionSummary } from "../judge/scoring";
import { playMascotArt, playMascotLabel } from "./mascot/art";
import { summaryMascotExpression, type PlayMascotId } from "./mascot/mood";
import { CloseIcon, PlayIcon } from "./toolIcons";

type Props = {
  summary: SessionSummary;
  mascotId?: PlayMascotId | null;
  showMascot?: boolean;
  onClose: () => void;
  onReplay: () => void;
};

export function SummaryModal({ summary, mascotId = null, showMascot = false, onClose, onReplay }: Props) {
  const tendency =
    summary.tendency === "no tempo"
      ? "no tempo"
      : `${summary.tendency} ${Math.abs(summary.averageMs)} ms`;
  const expression = summaryMascotExpression(summary.accuracy);

  const hasMascot = Boolean(showMascot && mascotId);

  return (
    <div className={`summary${hasMascot ? " has-mascot" : ""}`} data-screen="summary">
      {hasMascot && mascotId ? (
        <div
          className="summary-mascot"
          data-mascot={mascotId}
          data-expression={expression}
          role="img"
          aria-label={playMascotLabel(mascotId, expression)}
        >
          <img src={playMascotArt(mascotId, expression)} alt="" draggable={false} />
        </div>
      ) : null}
      <div className="summary-metrics">
        <div className="summary-score">
          <span>Pontuação</span>
          <strong>{summary.score}</strong>
        </div>
        <div className="summary-score">
          <span>Precisão</span>
          <strong>{summary.accuracy}%</strong>
        </div>
      </div>
      <div className="counters summary-counters">
        <div className="summary-card is-perfect">
          <strong>{summary.perfect}</strong>
          <span>Perfeito</span>
        </div>
        <div className="summary-card is-good">
          <strong>{summary.good}</strong>
          <span>Bom</span>
        </div>
        <div className="summary-card is-poor">
          <strong>{summary.poor ?? 0}</strong>
          <span>Ruim</span>
        </div>
        <div className="summary-card is-miss">
          <strong>{summary.miss}</strong>
          <span>Errou</span>
        </div>
      </div>
      <p className="summary-detail">
        Combo máximo: <strong>{summary.maxCombo}</strong>
      </p>
      <p className="summary-detail">
        Tendência: <strong>{tendency}</strong>
      </p>
      <div className="summary-actions">
        <button
          type="button"
          className="btn primary icon-action-btn"
          aria-label="Tocar novamente"
          title="Tocar novamente"
          onClick={onReplay}
        >
          <PlayIcon />
        </button>
        <button
          type="button"
          className="btn icon-action-btn"
          aria-label="Fechar"
          title="Fechar"
          onClick={onClose}
        >
          <CloseIcon />
        </button>
      </div>
    </div>
  );
}
