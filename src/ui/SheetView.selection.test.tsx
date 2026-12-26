import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_COLORS } from "../pieces/colors";
import type { Score } from "../types/score";
import { SheetView } from "./SheetView";

const sampleScore: Score = {
  version: 1,
  title: "Sample",
  bpm: 110,
  timeSignature: [4, 4],
  audio: { drums: null, backing: null },
  sections: [{ id: "s0", name: "Groove", startBar: 0, barCount: 4, kind: "groove" }],
  notes: [
    { bar: 1, t: 0, piece: "kick", vel: 110 },
    { bar: 1, t: 1, piece: "snare", vel: 115 },
    { bar: 3, t: 0, piece: "crash", vel: 120 },
  ],
};

describe("SheetView touch selection controls and always-visible Treinar", () => {
  it("keeps Treinar visible with full-song tooltip when no bars are selected, and renders Marcar toggle", () => {
    const html = renderToStaticMarkup(
      <SheetView
        score={sampleScore}
        form="expanded"
        colored
        colors={DEFAULT_COLORS}
        enabledPieces={["kick", "snare", "crash"]}
        looping={false}
        clock={{ currentBeat: () => 0, beatsPerBar: 4 }}
        selection={null}
        collapseLabel="Recolher partitura"
        trainDisabled={false}
        trainTooltip="Treinar música (c. 2–4, só bateria)"
        trainRangeLabel="c. 2–4"
        onTrain={() => {}}
        onClearSelection={() => {}}
        onForm={() => {}}
        onSelect={() => {}}
        onCollapse={() => {}}
      />,
    );
    expect(html).toContain("Treinar");
    expect(html).toContain('title="Treinar música (c. 2–4, só bateria)"');
    expect(html).toContain("c. 2–4");
    expect(html).toContain('aria-label="Marcar trecho (2 toques)"');
    // No clear button or handles when selection is null
    expect(html).not.toContain('aria-label="Limpar seleção"');
    expect(html).not.toContain('data-selection-handle="start"');
  });

  it("renders tactile start/end resize handles and clear button when a selection is active", () => {
    const html = renderToStaticMarkup(
      <SheetView
        score={sampleScore}
        form="expanded"
        colored
        colors={DEFAULT_COLORS}
        enabledPieces={["kick", "snare", "crash"]}
        looping={false}
        clock={{ currentBeat: () => 0, beatsPerBar: 4 }}
        selection={{ start: 1, end: 2 }}
        collapseLabel="Recolher partitura"
        trainDisabled={false}
        trainTooltip="Treinar trecho (c. 2–3)"
        trainRangeLabel="c. 2–3"
        onTrain={() => {}}
        onClearSelection={() => {}}
        onForm={() => {}}
        onSelect={() => {}}
        onCollapse={() => {}}
      />,
    );
    expect(html).toContain('data-selection-handle="start"');
    expect(html).toContain('data-selection-handle="end"');
    expect(html).toContain('aria-label="Ajustar início da seleção"');
    expect(html).toContain('aria-label="Ajustar fim da seleção"');
    expect(html).toContain('aria-label="Limpar seleção"');
    expect(html).toContain('title="Treinar trecho (c. 2–3)"');
  });

  it("renders disabled Treinar with empty-drum tooltip when chart has zero drum notes", () => {
    const html = renderToStaticMarkup(
      <SheetView
        score={{ ...sampleScore, notes: [] }}
        form="expanded"
        colored
        colors={DEFAULT_COLORS}
        enabledPieces={[]}
        looping={false}
        clock={{ currentBeat: () => 0, beatsPerBar: 4 }}
        selection={null}
        collapseLabel="Recolher partitura"
        trainDisabled
        trainTooltip="Esta música não possui notas de bateria"
        onTrain={() => {}}
        onForm={() => {}}
        onSelect={() => {}}
        onCollapse={() => {}}
      />,
    );
    expect(html).toContain("Treinar");
    expect(html).toContain("disabled");
    expect(html).toContain('title="Esta música não possui notas de bateria"');
  });

  it("shows 2-tap guidance banner when markMode is active and omits handles in embedded studio mode", () => {
    const markHtml = renderToStaticMarkup(
      <SheetView
        score={sampleScore}
        form="expanded"
        colored
        colors={DEFAULT_COLORS}
        enabledPieces={["kick", "snare"]}
        looping={false}
        clock={{ currentBeat: () => 0, beatsPerBar: 4 }}
        selection={null}
        markMode={{ active: true, firstBar: { start: 1, end: 1 } }}
        collapseLabel="Recolher partitura"
        onTrain={() => {}}
        onForm={() => {}}
        onSelect={() => {}}
        onCollapse={() => {}}
      />,
    );
    expect(markHtml).toContain("Início: c. 2 — toque no compasso final");
    expect(markHtml).toContain('data-mark-mode="1"');

    const embeddedHtml = renderToStaticMarkup(
      <SheetView
        score={sampleScore}
        form="expanded"
        colored
        colors={DEFAULT_COLORS}
        enabledPieces={["kick", "snare"]}
        looping={false}
        clock={{ currentBeat: () => 0, beatsPerBar: 4 }}
        selection={{ start: 1, end: 1 }}
        collapseLabel="Partitura"
        embedded
        onForm={() => {}}
        onSelect={() => {}}
        onCollapse={() => {}}
      />,
    );
    expect(embeddedHtml).not.toContain('data-selection-handle="start"');
  });
});
