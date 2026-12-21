import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_COLORS } from "../pieces/colors";
import { DEFAULT_JUDGE_DIFFICULTY } from "../judge/difficulty";
import { emptyLoop } from "../train/loop";
import { PlayTopBar } from "./PlayTopBar";
import { SheetView } from "./SheetView";
import { ViewModeSwitch } from "./ViewModeSwitch";

function buttonHtml(html: string, ariaLabel: string): string {
  const pattern = new RegExp(`<button\\b[^>]*aria-label="${ariaLabel}"[^>]*>[\\s\\S]*?<\\/button>`);
  const match = html.match(pattern);
  expect(match, `button ${ariaLabel}`).toBeTruthy();
  return match![0];
}

function visibleText(button: string): string {
  return button.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
}

describe("icon-first gameplay controls", () => {
  it("renders Vista 3D, Vista 2D and Só partitura as icon-only buttons without visible mode text", () => {
    const html = renderToStaticMarkup(<ViewModeSwitch mode="rockband" onMode={() => {}} />);
    for (const label of ["Vista 3D", "Vista 2D", "Só partitura"] as const) {
      const button = buttonHtml(html, label);
      expect(button).toContain(`title="${label}"`);
      expect(visibleText(button)).toBe("");
    }
    expect(html).not.toContain(">Só partitura<");
    expect(html).not.toContain(">3D<");
    expect(html).not.toContain(">2D<");
  });

  it("renders Partitura compacta and Partitura completa as icon-only buttons", () => {
    const html = renderToStaticMarkup(
      <SheetView
        score={null}
        form="compact"
        colored={false}
        colors={DEFAULT_COLORS}
        enabledPieces={[]}
        looping={false}
        clock={{ currentBeat: () => 0, beatsPerBar: 4 }}
        selection={null}
        collapseLabel="Recolher partitura"
        onForm={() => {}}
        onSelect={() => {}}
        onCollapse={() => {}}
      />,
    );
    for (const label of ["Partitura compacta", "Partitura completa"] as const) {
      const button = buttonHtml(html, label);
      expect(button).toContain(`title="${label}"`);
      expect(visibleText(button)).toBe("");
    }
    expect(html).not.toContain(">Compacta<");
    expect(html).not.toContain(">Completa<");
    expect(html).toContain('aria-label="Recolher partitura"');
  });

  it("keeps distinct song-pill actions instead of two identical pencil buttons", () => {
    const html = renderToStaticMarkup(
      <PlayTopBar
        title="Groove Verso"
        isFavorite={false}
        onToggleFavorite={() => {}}
        canEdit
        canForkCopy
        judgeDifficulty={DEFAULT_JUDGE_DIFFICULTY}
        onJudgeDifficulty={() => {}}
        playing={false}
        countIn={false}
        loop={emptyLoop()}
        loopError=""
        songBpm={90}
        rate={1}
        freeBpm={90}
        hasAudio={false}
        metronome={false}
        mode="rockband"
        scoreOpen
        scoreLabel="Ocultar partitura"
        onMenu={() => {}}
        onEdit={() => {}}
        onForkCopy={() => {}}
        onPlay={() => {}}
        onStop={() => {}}
        onLoop={() => {}}
        onTempo={() => {}}
        onMetronome={() => {}}
        onMode={() => {}}
        onToggleScore={() => {}}
        mixer={null}
      />,
    );

    const editButtons = html.match(/<button\b[^>]*class="song-edit"[^>]*>[\s\S]*?<\/button>/g) ?? [];
    expect(editButtons).toHaveLength(2);
    expect(html).toContain('aria-label="Editar chart"');
    expect(html).toContain('aria-label="Editar cópia no Estúdio"');
    expect(html).toContain('title="Editar chart"');
    expect(html).toContain('title="Editar cópia no Estúdio"');
    expect(editButtons[0]).not.toBe(editButtons[1]);
    expect(html).toContain('aria-label="Ocultar partitura"');
    expect(html).toContain('title="Ocultar partitura"');
  });
});
