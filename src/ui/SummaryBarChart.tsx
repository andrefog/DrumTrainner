import { formatSignedDelta, type BestRunCounts } from "../judge/bestRun";
import type { ExperienceMode } from "../theme/themes";

export type SummaryBucketKey = keyof BestRunCounts;

export type SummaryBarItem = {
  key: SummaryBucketKey;
  cssClass: "is-perfect" | "is-good" | "is-poor" | "is-miss";
  labelAdult: string;
  labelKids: string;
  current: number;
  previous: number | null;
  currentHeightPct: number;
  previousHeightPct: number | null;
  delta: number | null;
};

const BUCKET_META: readonly {
  key: SummaryBucketKey;
  cssClass: SummaryBarItem["cssClass"];
  labelAdult: string;
  labelKids: string;
}[] = [
  { key: "perfect", cssClass: "is-perfect", labelAdult: "Perfeito", labelKids: "Incrível" },
  { key: "good", cssClass: "is-good", labelAdult: "Bom", labelKids: "Bom" },
  { key: "bad", cssClass: "is-poor", labelAdult: "Ruim", labelKids: "Quase" },
  { key: "miss", cssClass: "is-miss", labelAdult: "Errou", labelKids: "Escapou" },
];

const MIN_NONZERO_BAR_PCT = 4;

/**
 * Pure scale computation shared by all 4 judgment groups (`current` + optional `previousBest`).
 * Safe against all-zero runs (never divides by zero; 0 stays flush at 0%, >0 gets >=4% visible height).
 */
export function computeSummaryBarScale(
  current: BestRunCounts,
  previousBest: BestRunCounts | null,
): { maxValue: number; items: SummaryBarItem[] } {
  const candidates = [current.perfect, current.good, current.bad, current.miss];
  if (previousBest) {
    candidates.push(
      previousBest.perfect,
      previousBest.good,
      previousBest.bad,
      previousBest.miss,
    );
  }
  const maxValue = candidates.reduce((acc, n) => (Number.isFinite(n) && n > acc ? n : acc), 0);

  const toPct = (value: number): number => {
    if (!(value > 0) || !(maxValue > 0)) return 0;
    const raw = (value / maxValue) * 100;
    return Math.max(MIN_NONZERO_BAR_PCT, Math.round(raw * 10) / 10);
  };

  const items: SummaryBarItem[] = BUCKET_META.map((meta) => {
    const curVal = Math.max(0, Math.round(current[meta.key] || 0));
    const prevVal = previousBest ? Math.max(0, Math.round(previousBest[meta.key] || 0)) : null;
    return {
      ...meta,
      current: curVal,
      previous: prevVal,
      currentHeightPct: toPct(curVal),
      previousHeightPct: prevVal != null ? toPct(prevVal) : null,
      delta: prevVal != null ? curVal - prevVal : null,
    };
  });

  return { maxValue, items };
}

export function SummaryBarChart({
  current,
  previousBest,
  experienceMode = "adult",
}: {
  current: BestRunCounts;
  previousBest: BestRunCounts | null;
  experienceMode?: ExperienceMode;
}) {
  const isKids = experienceMode === "kids";
  const hasBest = previousBest != null;
  const { items } = computeSummaryBarScale(current, previousBest);

  return (
    <section
      className={`summary-chart${isKids ? " is-kids" : ""}${hasBest ? " has-best" : ""}`}
      aria-label="Comparação de acertos por classificação"
      data-summary-chart="1"
    >
      {hasBest ? (
        <div className="summary-chart-legend" aria-hidden="true">
          <span className="summary-legend-item">
            <span className="summary-legend-swatch is-current" />
            <span>Atual</span>
          </span>
          <span className="summary-legend-item">
            <span className="summary-legend-swatch is-best" />
            <span>Melhor</span>
          </span>
        </div>
      ) : null}
      <div className="summary-chart-groups">
        {items.map((item) => {
          const label = isKids ? item.labelKids : item.labelAdult;
          const tooltip =
            item.previous != null
              ? `${label}: ${item.current} (melhor: ${item.previous}, ${formatSignedDelta(item.delta ?? 0)})`
              : `${label}: ${item.current}`;
          return (
            <div
              key={item.key}
              className={`summary-chart-group ${item.cssClass}`}
              data-bucket={item.key}
              title={tooltip}
              aria-label={tooltip}
            >
              <div className="summary-chart-bars">
                <div className="summary-bar-col is-current">
                  {!isKids ? (
                    <span className="summary-bar-val is-current">{item.current}</span>
                  ) : null}
                  <div className="summary-bar-track">
                    <div
                      className={`summary-bar is-current${item.current === 0 ? " is-zero" : ""}`}
                      style={{ height: `${item.currentHeightPct}%` }}
                      data-bar-role="current"
                      data-bar-value={item.current}
                    />
                  </div>
                </div>
                {item.previous != null && item.previousHeightPct != null ? (
                  <div className="summary-bar-col is-best">
                    {!isKids ? (
                      <span className="summary-bar-val is-best">{item.previous}</span>
                    ) : null}
                    <div className="summary-bar-track">
                      <div
                        className={`summary-bar is-best${item.previous === 0 ? " is-zero" : ""}`}
                        style={{ height: `${item.previousHeightPct}%` }}
                        data-bar-role="best"
                        data-bar-value={item.previous}
                      />
                    </div>
                  </div>
                ) : null}
              </div>
              <span className="summary-chart-label">{label}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
