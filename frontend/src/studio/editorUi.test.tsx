import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_COLORS } from "../pieces/colors";
import { chartToScore, notesForBar } from "./chartConvert";
import { addNote, clearBar, commitChart, seedEditorHistory, toggleFlam, undoChart } from "./editorOps";
import { createReturnToEditor, editorSessionIsDirty } from "./editorReturn";
import { buildPreviewHits } from "./playback";
import { flamGraceAudioTime, flamGraceVelocity, FLAM_GRACE_LEAD_SEC } from "./flamPlayback";
import { createBlankSession } from "./session";
import { SongEditor } from "./SongEditor";
import { emptyChart } from "./types";
import { SheetView } from "../ui/SheetView";
import { PlayTopBar } from "../ui/PlayTopBar";
import { DEFAULT_JUDGE_DIFFICULTY } from "../judge/difficulty";
import { emptyLoop } from "../train/loop";
import { MySongsLibrary } from "./MySongsLibrary";
import { officialSongById } from "./catalog";

function countMatches(html: string, pattern: RegExp): number {
  return html.match(pattern)?.length ?? 0;
}

describe("studio editor UI", () => {
  it("renders a compact editor with one internal Play, one trash, staff colored-notes toggle, and grid eraser", () => {
    const session = createBlankSession();
    const html = renderToStaticMarkup(
      <SongEditor
        session={session}
        experienceMode="adult"
        colors={DEFAULT_COLORS}
        colored
        onColored={() => {}}
        onClose={() => {}}
        onSave={async () => {}}
        onPlayInGame={() => {}}
      />,
    );

    expect(html).not.toContain("Editor / Compositor");
    expect(html).toContain('placeholder="Título"');
    expect(html).toContain('placeholder="Artista"');
    expect(html).toContain('aria-label="Tocar"');
    expect(html).toContain('aria-label="Testar no jogo"');
    expect(html).toContain('title="Testar no jogo"');
    expect(countMatches(html, /aria-label="Tocar"/g)).toBe(1);
    expect(countMatches(html, /aria-label="Excluir compasso"/g)).toBe(1);
    expect(html).not.toContain('aria-label="Limpar"');
    expect(html).toContain('aria-label="Limpar notas do compasso"');
    expect(html).toContain('title="Limpar notas do compasso"');
    expect(html).toContain('aria-label="Notas coloridas"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain("studio-staff-head");
    expect(html.indexOf("Limpar notas do compasso")).toBeLessThan(html.indexOf("Bumbo"));
    expect(html).toContain("Privado");
    expect(html).toContain("studio-editor");
  });

  it("clears only the current bar notes and restores them with undo", () => {
    let chart = addNote(emptyChart("Clear"), 0, 0, "snare");
    chart = addNote(chart, 0, 4, "kick");
    let history = seedEditorHistory(chart);
    history = commitChart(history, clearBar(history.present, 0));
    expect(history.present.notes).toHaveLength(0);
    expect(history.present.sections.length).toBeGreaterThan(0);
    history = undoChart(history);
    expect(history.present.notes).toHaveLength(2);
  });

  it("passes flam flags into the staff score and draws slash plus slur", () => {
    let chart = addNote(emptyChart("Flam"), 0, 0, "snare");
    chart = toggleFlam(chart, 0, 0, "snare");
    expect(chart.notes[0]?.graceHand === "R" || chart.notes[0]?.graceHand === "L").toBe(true);
    const notes = notesForBar(chart, 0);
    expect(notes[0]?.graceHand).toBeTruthy();
    const score = chartToScore(chart);
    expect(score.notes.some((note) => note.graceHand === "R" || note.graceHand === "L")).toBe(true);
    const html = renderToStaticMarkup(
      <SheetView
        score={score}
        form="expanded"
        colored
        colors={DEFAULT_COLORS}
        enabledPieces={["snare"]}
        looping={false}
        clock={{ currentBeat: () => 0, beatsPerBar: 4 }}
        selection={{ start: 0, end: 0 }}
        collapseLabel="Partitura"
        embedded
        onForm={() => {}}
        onSelect={() => {}}
        onCollapse={() => {}}
      />,
    );
    expect(html).toContain('data-flam="1"');
    expect(html).toContain("sheet-flam-slash");
    expect(html).toContain("sheet-flam-slur");
  });

  it("schedules a quieter flam grace hit about 28 ms before the main note", () => {
    let chart = addNote(emptyChart("Flam audio"), 0, 1, "snare", 100);
    chart = toggleFlam(chart, 0, 4, "snare");
    const hits = buildPreviewHits(chart, null);
    expect(hits.some((hit) => hit.graceHand)).toBe(true);
    expect(flamGraceVelocity(100)).toBe(35);
    expect(flamGraceAudioTime(1.5)).toBeCloseTo(1.5 - FLAM_GRACE_LEAD_SEC, 5);
  });
});

describe("editor to game navigation", () => {
  it("stores return-to-editor origin and shows Voltar ao editor in the game bar", () => {
    const session = createBlankSession();
    session.chart.title = "Rascunho";
    const origin = createReturnToEditor(session, true);
    expect(origin.isDraft).toBe(true);
    expect(origin.session.chart.title).toBe("Rascunho");
    expect(editorSessionIsDirty(session, JSON.stringify(session.chart), session.visibility)).toBe(false);

    const html = renderToStaticMarkup(
      <PlayTopBar
        title="Rascunho"
        canEdit={false}
        judgeDifficulty={DEFAULT_JUDGE_DIFFICULTY}
        onJudgeDifficulty={() => {}}
        playing={false}
        countIn={false}
        loop={emptyLoop()}
        loopError=""
        songBpm={100}
        rate={1}
        freeBpm={100}
        hasAudio={false}
        metronome={false}
        mode="rockband"
        scoreOpen={false}
        scoreLabel="Mostrar partitura"
        onMenu={() => {}}
        onEdit={() => {}}
        onReturnToEditor={() => {}}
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
    expect(html).toContain('aria-label="Voltar ao editor"');
    expect(html).toContain('title="Voltar ao editor"');
  });
});

describe("compositions list edit affordance", () => {
  it("renders a disabled Editar toolbar button until exactly one song is selected", () => {
    const official = officialSongById("preset:groove_verso")!;
    const html = renderToStaticMarkup(
      <MySongsLibrary
        profile={{ id: "p1", name: "Ana", experienceMode: "adult" }}
        songs={[official]}
        filter="all"
        error=""
        onFilter={() => {}}
        onClose={() => {}}
        onCreate={() => {}}
        onImport={async () => {}}
        onPlay={() => {}}
        onEdit={() => {}}
        onFork={() => {}}
        onToggleVisibility={() => {}}
        onDelete={() => {}}
      />,
    );
    expect(html).toContain('title="Selecione 1 música para editar"');
    expect(html).toContain("disabled");
    expect(html).toContain('aria-label="Editar cópia"');
    expect(html).toContain("Selecionar");
  });
});
