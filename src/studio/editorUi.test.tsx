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
import { SHEET_GAP, SHEET_STAFF_TOP, buildSheetStickingMarks, sheetNoteStemDown } from "../notation/geometry";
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
    expect(html).toContain('aria-label="Testar no treino"');
    expect(html).toContain('title="Testar no treino"');
    expect(html).toContain('aria-label="Ouvir áudio"');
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

  it("draws a slash and curved slur on every consecutive hi-hat flam and respects colored-notes toggle", () => {
    let chart = emptyChart("Hi-hat flams");
    for (const step of [0, 1, 2, 3]) {
      chart = toggleFlam(chart, 0, step, "hihat_closed");
    }
    chart = toggleFlam(chart, 0, 4, "snare");
    const score = chartToScore(chart);
    const renderStaff = (colored: boolean) =>
      renderToStaticMarkup(
        <SheetView
          score={score}
          form="expanded"
          colored={colored}
          colors={DEFAULT_COLORS}
          enabledPieces={["hihat_closed", "snare"]}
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

    const coloredHtml = renderStaff(true);
    const hihatFlamGroups = coloredHtml.match(/<g class="sheet-note" data-piece="hihat_closed" data-flam="1">[\s\S]*?<\/g>(?=<g class="sheet-note"|<g class="sheet-beam"|<g class="sheet-hand-mark"|<\/svg>)/g) ?? [];
    expect(hihatFlamGroups).toHaveLength(4);
    for (const group of hihatFlamGroups) {
      expect(group).toContain("sheet-flam-slash");
      expect(group).toContain("sheet-flam-slur");
      expect(group).toContain(DEFAULT_COLORS.hihat_closed);
    }

    const monoHtml = renderStaff(false);
    expect(countMatches(monoHtml, /class="sheet-flam-slur"/g)).toBe(5);
    expect(monoHtml).not.toContain(DEFAULT_COLORS.hihat_closed);
  });

  it("renders R/L sticking strictly above the staff for hand notes only and keeps all hand letters in bars with a flam", () => {
    const score = {
      version: 1 as const,
      title: "Sad But True (Comp. 1–2)",
      bpm: 89,
      timeSignature: [4, 4] as [number, number],
      audio: { drums: null, backing: null },
      sections: [],
      notes: [
        // Bar 0
        { bar: 0, t: 0, piece: "kick" as const, vel: 118 },
        { bar: 0, t: 0, piece: "hihat_closed" as const, vel: 98, hand: "R" as const },
        { bar: 0, t: 1, piece: "snare" as const, vel: 120, hand: "L" as const },
        { bar: 0, t: 2, piece: "kick" as const, vel: 116 },
        { bar: 0, t: 2, piece: "hihat_closed" as const, vel: 96, hand: "R" as const },
        { bar: 0, t: 3, piece: "snare" as const, vel: 120, hand: "L" as const },
        // Bar 1 (contains a snare flam on beat 2 alongside regular hand notes)
        { bar: 1, t: 0, piece: "kick" as const, vel: 118 },
        { bar: 1, t: 0, piece: "hihat_closed" as const, vel: 98, hand: "R" as const },
        { bar: 1, t: 1, piece: "snare" as const, vel: 122, hand: "L" as const, graceHand: "R" as const },
        { bar: 1, t: 2, piece: "kick" as const, vel: 116 },
        { bar: 1, t: 2, piece: "hihat_closed" as const, vel: 96, hand: "R" as const },
        { bar: 1, t: 3, piece: "snare" as const, vel: 120, hand: "L" as const },
      ],
    };

    // Bar 1 must keep all 4 hand sticking marks (R, L, R, L), never dropping non-flam hand notes to a lone "L".
    const bar1Marks = buildSheetStickingMarks(score.notes.filter((n) => n.bar === 1), 4);
    expect(bar1Marks.map((m) => m.hand)).toEqual(["R", "L", "R", "L"]);

    // Foot pieces never receive sticking marks; rudiment companion grace hits 0.08 beats before a flam are deduplicated.
    const rudimentMarks = buildSheetStickingMarks(
      [
        { piece: "kick", t: 0, hand: "R" },
        { piece: "hihat_pedal", t: 1, hand: "L" },
        { piece: "snare", t: 0, hand: "L" },
        { piece: "snare", t: 0.08, hand: "R", graceHand: "L" },
      ],
      4,
    );
    expect(rudimentMarks.map((m) => m.hand)).toEqual(["R"]);

    const html = renderToStaticMarkup(
      <SheetView
        score={score}
        form="expanded"
        colored
        colors={DEFAULT_COLORS}
        enabledPieces={["kick", "hihat_closed", "snare"]}
        looping={false}
        clock={{ currentBeat: () => 0, beatsPerBar: 4 }}
        selection={null}
        collapseLabel="Partitura"
        embedded
        onForm={() => {}}
        onSelect={() => {}}
        onCollapse={() => {}}
      />,
    );

    const handYs = [...html.matchAll(/<g class="sheet-hand-mark[^"]*"[^>]*><text[^>]*\sy="([^"]+)"/g)].map((m) => Number(m[1]));
    expect(handYs).toHaveLength(8);
    for (const y of handYs) {
      expect(y).toBeLessThan(SHEET_STAFF_TOP);
    }
  });

  it("restores the base stem-direction rule (kick and step < 2 point down; snare and mid/floor toms point up) on stems and beams", () => {
    for (const piece of ["kick", "crash", "hihat_closed", "hihat_open", "hihat_pedal", "ride", "tom_high"]) {
      expect(sheetNoteStemDown(piece), `${piece} stem should point down`).toBe(true);
    }
    for (const piece of ["tom_mid", "snare", "tom_floor"]) {
      expect(sheetNoteStemDown(piece), `${piece} stem should point up`).toBe(false);
    }

    const score = {
      version: 1 as const,
      title: "Stems",
      bpm: 100,
      timeSignature: [4, 4] as [number, number],
      audio: { drums: null, backing: null },
      sections: [],
      notes: [
        { bar: 0, t: 0, piece: "hihat_closed" as const, vel: 100 },
        { bar: 0, t: 0.5, piece: "hihat_closed" as const, vel: 100 },
        { bar: 0, t: 1, piece: "snare" as const, vel: 110 },
        { bar: 0, t: 1.5, piece: "snare" as const, vel: 110 },
        { bar: 0, t: 2, piece: "kick" as const, vel: 115 },
        { bar: 0, t: 2.5, piece: "tom_high" as const, vel: 100 },
        { bar: 0, t: 3, piece: "tom_mid" as const, vel: 100 },
        { bar: 0, t: 3.5, piece: "tom_floor" as const, vel: 100 },
      ],
    };

    const html = renderToStaticMarkup(
      <SheetView
        score={score}
        form="expanded"
        colored
        colors={DEFAULT_COLORS}
        enabledPieces={["hihat_closed", "snare", "kick", "tom_high", "tom_mid", "tom_floor"]}
        looping={false}
        clock={{ currentBeat: () => 0, beatsPerBar: 4 }}
        selection={null}
        collapseLabel="Partitura"
        onForm={() => {}}
        onSelect={() => {}}
        onCollapse={() => {}}
      />,
    );

    const stems = [...html.matchAll(/data-piece="([^"]+)"[\s\S]*?<line class="sheet-note-stem"[^>]*y1="([^"]+)"[^>]*y2="([^"]+)"/g)].map(
      ([, piece, y1, y2]) => ({ piece, y1: Number(y1), y2: Number(y2) }),
    );
    expect(stems).toHaveLength(8);
    for (const stem of stems) {
      if (sheetNoteStemDown(stem.piece!)) expect(stem.y2, `${stem.piece} stem down`).toBeGreaterThan(stem.y1);
      else expect(stem.y2, `${stem.piece} stem up`).toBeLessThan(stem.y1);
    }

    // Verify hi-hat beam sits below hi-hat noteheads and snare beam sits above snare noteheads.
    const beamYs = [...html.matchAll(/<g class="sheet-beam"><line[^>]*y1="([^"]+)"/g)].map((m) => Number(m[1]));
    expect(beamYs).toHaveLength(2);
    const hihatY = SHEET_STAFF_TOP - 0.5 * SHEET_GAP;
    const snareY = SHEET_STAFF_TOP + 2.5 * SHEET_GAP;
    expect(beamYs[0]).toBeGreaterThan(hihatY);
    expect(beamYs[1]).toBeLessThan(snareY);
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
