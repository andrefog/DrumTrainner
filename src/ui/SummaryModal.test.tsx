import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { evaluateBestRun, summaryToBestRun } from "../judge/bestRun";
import type { SessionSummary } from "../judge/scoring";
import { computeSummaryBarScale } from "./SummaryBarChart";
import { clampRainbowPosition } from "./SummaryKidsRainbowBar";
import { SummaryModal } from "./SummaryModal";

const baseSummary: SessionSummary = {
  score: 1650,
  accuracy: 88,
  perfect: 24,
  good: 6,
  poor: 2,
  miss: 1,
  maxCombo: 19,
  averageMs: -14,
  tendency: "adiantado",
};

describe("SummaryModal (left mascot, Kids rainbow bar, BestRun comparison & grouped chart)", () => {
  it("computes shared vertical bar scale safely including all-zero runs and minimum height for non-zero bars", () => {
    const zeroScale = computeSummaryBarScale(
      { perfect: 0, good: 0, bad: 0, miss: 0 },
      null,
    );
    expect(zeroScale.maxValue).toBe(0);
    expect(zeroScale.items.every((i) => i.currentHeightPct === 0)).toBe(true);

    const mixedScale = computeSummaryBarScale(
      { perfect: 100, good: 1, bad: 0, miss: 50 },
      { perfect: 80, good: 20, bad: 0, miss: 10 },
    );
    expect(mixedScale.maxValue).toBe(100);
    expect(mixedScale.items[0].currentHeightPct).toBe(100);
    expect(mixedScale.items[0].previousHeightPct).toBe(80);
    expect(mixedScale.items[1].currentHeightPct).toBe(4); // subtle visible floor for small >0 value
    expect(mixedScale.items[2].currentHeightPct).toBe(0);
    expect(mixedScale.items[2].previousHeightPct).toBe(0);
  });

  it("renders Adult/Pro first run without duplicate pastel comparison bars and with left-peeking mascot", () => {
    const firstComparison = evaluateBestRun(summaryToBestRun(baseSummary), null, true);
    const html = renderToStaticMarkup(
      <SummaryModal
        summary={baseSummary}
        experienceMode="adult"
        comparison={firstComparison}
        mascotId="daddy"
        showMascot
        onClose={() => {}}
        onReplay={() => {}}
      />,
    );
    expect(html).toContain('data-mascot-side="left"');
    expect(html).toContain("Primeira jogada! Recorde inicial");
    expect(html).toContain("Perfeito");
    expect(html).toContain("Errou");
    expect(html).toContain('data-bar-role="current"');
    // Must NOT render duplicate pastel best bar on 1st run
    expect(html).not.toContain('data-bar-role="best"');
    expect(html).not.toContain("summary-chart-legend");
  });

  it("renders Adult/Pro new record comparing against previousBest with signed deltas and grouped pastel bars", () => {
    const prev = summaryToBestRun({
      ...baseSummary,
      score: 1200,
      accuracy: 82,
      perfect: 18,
      good: 8,
      poor: 3,
      miss: 4,
      maxCombo: 12,
    });
    const comparison = evaluateBestRun(summaryToBestRun(baseSummary), prev, true);
    const html = renderToStaticMarkup(
      <SummaryModal
        summary={baseSummary}
        experienceMode="adult"
        comparison={comparison}
        mascotId="daddy"
        showMascot
        onClose={() => {}}
        onReplay={() => {}}
      />,
    );
    expect(html).toContain("Novo recorde!");
    expect(html).toContain("+450 pts");
    expect(html).toContain("+6%");
    expect(html).toContain('data-bar-role="current"');
    expect(html).toContain('data-bar-role="best"');
    expect(html).toContain("summary-chart-legend");
    expect(html).toContain("Atual");
    expect(html).toContain("Melhor");
  });

  it("renders Kids visual rainbow bar + record flag, friendly chart labels, and hides raw metrics inside Ver detalhes", () => {
    const prev = summaryToBestRun({ ...baseSummary, score: 1100, accuracy: 70 });
    const comparison = evaluateBestRun(summaryToBestRun(baseSummary), prev, true);
    const html = renderToStaticMarkup(
      <SummaryModal
        summary={baseSummary}
        experienceMode="kids"
        comparison={comparison}
        mascotId="liz"
        showMascot
        onClose={() => {}}
        onReplay={() => {}}
      />,
    );

    expect(html).toContain('data-kids-rainbow="1"');
    expect(html).toContain('data-rainbow-pointer="1"');
    expect(html).toContain('data-rainbow-flag="1"');
    expect(html).toContain("Você passou sua marca!");
    expect(html).toContain("Incrível");
    expect(html).toContain("Quase");
    expect(html).toContain("Escapou");
    expect(html).toContain("<summary>Ver detalhes</summary>");
    // Exact metrics only appear inside <details>, not as top hero cards
    expect(html).not.toContain("summary-metrics");
    // Rainbow extremes safely clamped inside [4, 96]%
    expect(clampRainbowPosition(0)).toBe(4);
    expect(clampRainbowPosition(100)).toBe(96);
  });

  it("omits Kids record flag on 1st run when previousBest is null", () => {
    const firstComparison = evaluateBestRun(summaryToBestRun(baseSummary), null, true);
    const html = renderToStaticMarkup(
      <SummaryModal
        summary={baseSummary}
        experienceMode="kids"
        comparison={firstComparison}
        mascotId="liz"
        showMascot
        onClose={() => {}}
        onReplay={() => {}}
      />,
    );
    expect(html).toContain('data-rainbow-pointer="1"');
    expect(html).not.toContain('data-rainbow-flag="1"');
    expect(html).toContain("Primeira jogada!");
  });
});
