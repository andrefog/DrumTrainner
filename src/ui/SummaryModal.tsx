import {
  bestRunStatusCopy,
  formatSignedDelta,
  type BestRunComparison,
  type BestRunCounts,
} from "../judge/bestRun";
import type { SessionSummary } from "../judge/scoring";
import type { ExperienceMode } from "../theme/themes";
import { playMascotArt, playMascotLabel } from "./mascot/art";
import { summaryMascotExpression, type PlayMascotId } from "./mascot/mood";
import { SummaryBarChart } from "./SummaryBarChart";
import { SummaryKidsRainbowBar } from "./SummaryKidsRainbowBar";
import { CloseIcon, PlayIcon } from "./toolIcons";

type Props = {
  summary: SessionSummary;
  experienceMode?: ExperienceMode;
  comparison?: BestRunComparison | null;
  mascotId?: PlayMascotId | null;
  showMascot?: boolean;
  onClose: () => void;
  onReplay: () => void;
};

export function SummaryModal({
  summary,
  experienceMode = "adult",
  comparison = null,
  mascotId = null,
  showMascot = false,
  onClose,
  onReplay,
}: Props) {
  const isKids = experienceMode === "kids";
  const tendency =
    summary.tendency === "no tempo"
      ? "no tempo"
      : `${summary.tendency} ${Math.abs(summary.averageMs)} ms`;
  const expression = summaryMascotExpression(summary.accuracy);
  const hasMascot = Boolean(showMascot && mascotId);

  const currentCounts: BestRunCounts = comparison?.current.counts ?? {
    perfect: summary.perfect,
    good: summary.good,
    bad: summary.poor ?? 0,
    miss: summary.miss,
  };
  const previousBest = comparison?.previousBest ?? null;
  const previousBestCounts = previousBest ? previousBest.counts : null;
  const deltas = comparison?.deltas ?? null;
  const statusInfo = comparison ? bestRunStatusCopy(comparison.status, experienceMode) : null;
  const totalNotes =
    currentCounts.perfect + currentCounts.good + currentCounts.bad + currentCounts.miss;

  return (
    <div
      className={`summary${hasMascot ? " has-mascot" : ""}${isKids ? " is-kids" : ""}`}
      data-screen="summary"
      data-experience-mode={experienceMode}
      data-record-status={comparison?.status ?? ""}
    >
      {hasMascot && mascotId ? (
        <div
          className="summary-mascot"
          data-mascot={mascotId}
          data-mascot-side="left"
          data-expression={expression}
          role="img"
          aria-label={playMascotLabel(mascotId, expression)}
        >
          <img src={playMascotArt(mascotId, expression)} alt="" draggable={false} />
        </div>
      ) : null}

      <div className="summary-content">
        {statusInfo ? (
          <div className={`summary-record-badge is-${statusInfo.tone}`} data-record-badge="1">
            <span>{statusInfo.label}</span>
          </div>
        ) : null}

        {isKids ? (
          <>
            <SummaryKidsRainbowBar
              accuracy={summary.accuracy}
              totalNotes={totalNotes}
              previousBestAccuracy={previousBest?.accuracy ?? null}
            />
            <SummaryBarChart
              current={currentCounts}
              previousBest={previousBestCounts}
              experienceMode="kids"
            />
            <details className="summary-kids-details" data-kids-details="1">
              <summary>Ver detalhes</summary>
              <div className="summary-kids-details-body">
                <div className="summary-kids-details-grid">
                  <span>
                    Pontuação: <strong>{summary.score}</strong>
                    {deltas ? <DeltaChip value={deltas.score} suffix=" pts" /> : null}
                  </span>
                  <span>
                    Precisão: <strong>{summary.accuracy}%</strong>
                    {deltas ? <DeltaChip value={deltas.accuracy} suffix="%" /> : null}
                  </span>
                  <span>
                    Combo máximo: <strong>{summary.maxCombo}</strong>
                  </span>
                  <span>
                    Tendência: <strong>{tendency}</strong>
                  </span>
                </div>
                <div className="summary-kids-counts-row">
                  <span>Perfeito: <strong>{currentCounts.perfect}</strong></span>
                  <span>Bom: <strong>{currentCounts.good}</strong></span>
                  <span>Ruim: <strong>{currentCounts.bad}</strong></span>
                  <span>Errou: <strong>{currentCounts.miss}</strong></span>
                </div>
              </div>
            </details>
          </>
        ) : (
          <>
            <div className="summary-metrics">
              <div className="summary-score">
                <span>Pontuação</span>
                <div className="summary-score-val">
                  <strong>{summary.score}</strong>
                  {deltas ? <DeltaChip value={deltas.score} suffix=" pts" /> : null}
                </div>
              </div>
              <div className="summary-score">
                <span>Precisão</span>
                <div className="summary-score-val">
                  <strong>{summary.accuracy}%</strong>
                  {deltas ? <DeltaChip value={deltas.accuracy} suffix="%" /> : null}
                </div>
              </div>
            </div>

            <SummaryBarChart
              current={currentCounts}
              previousBest={previousBestCounts}
              experienceMode="adult"
            />

            <div className="summary-details-list">
              <p className="summary-detail">
                Combo máximo: <strong>{summary.maxCombo}</strong>
                {deltas && deltas.maxCombo !== 0 ? (
                  <DeltaChip value={deltas.maxCombo} />
                ) : null}
              </p>
              <p className="summary-detail">
                Tendência: <strong>{tendency}</strong>
              </p>
            </div>
          </>
        )}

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
    </div>
  );
}

function DeltaChip({ value, suffix = "" }: { value: number; suffix?: string }) {
  const tone = value > 0 ? "is-up" : value < 0 ? "is-down" : "is-flat";
  return (
    <span className={`summary-delta ${tone}`} data-delta={value}>
      {formatSignedDelta(value, suffix)}
    </span>
  );
}
