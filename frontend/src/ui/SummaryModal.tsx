import type { SessionSummary } from "../judge/scoring";
import { CloseIcon, PlayIcon } from "./toolIcons";

type Props = {
  summary: SessionSummary;
  onClose: () => void;
  onReplay: () => void;
};

export function SummaryModal({ summary, onClose, onReplay }: Props) {
  const tendency =
    summary.tendency === "no tempo"
      ? "no tempo"
      : `${summary.tendency} ${Math.abs(summary.averageMs)} ms`;
  return (
    <div className="summary">
      <div className="summary-score">
        <span>Pontuação</span>
        <strong>{summary.score}</strong>
      </div>
      <div className="summary-score">
        <span>Precisão</span>
        <strong>{summary.accuracy}%</strong>
      </div>
      <div className="counters">
        <div>
          <strong>{summary.perfect}</strong>
          <span>Perfeito</span>
        </div>
        <div>
          <strong>{summary.good}</strong>
          <span>Bom</span>
        </div>
        <div>
          <strong>{summary.poor ?? 0}</strong>
          <span>Ruim</span>
        </div>
        <div>
          <strong>{summary.miss}</strong>
          <span>Errou</span>
        </div>
      </div>
      <p>
        Combo máximo: <strong>{summary.maxCombo}</strong>
      </p>
      <p>
        Tendência: <strong>{tendency}</strong>
      </p>
      <div className="summary-actions">
        <button type="button" className="btn primary icon-action-btn" aria-label="Tocar novamente" title="Tocar novamente" onClick={onReplay}>
          <PlayIcon />
        </button>
        <button type="button" className="btn icon-action-btn" aria-label="Fechar" title="Fechar" onClick={onClose}>
          <CloseIcon />
        </button>
      </div>
    </div>
  );
}
