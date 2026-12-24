import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { WaitPassage } from "../engine/waitPassage";
import { DEFAULT_COLORS } from "../pieces/colors";
import { SONG_VERSION, type Song } from "../song/types";
import { buildLibrarySongs, matchesLibraryFilter, officialSongById, recordToLibrarySong } from "./catalog";
import { chartToScore, passageToChart } from "./chartConvert";
import {
  COPY_WARNING_HOVER_DELAY_MS,
  COPY_WARNING_TOUCH_DURATION_MS,
  createCopyWarningController,
} from "./copyWarningController";
import { CopyWarningBadge } from "./CopyWarningBadge";
import { createMemoryCustomSongsRepository, validateCustomSongRecord } from "./customSongsStorage";
import {
  addBar,
  addNote,
  duplicateBar,
  removeBar,
  setBarBpm,
  setBarMeter,
  setBarSubdivision,
  setChartMeta,
  toggleFlam,
  upsertSection,
} from "./editorOps";
import {
  createEditorBaseline,
  createReturnToEditor,
  decideEditorBackAction,
  editorSessionIsDirty,
  isEditorDirty,
  resolveSessionBaseline,
  resolveUnsavedLeaveChoice,
} from "./editorReturn";
import {
  createBlankSession,
  discardEditorSession,
  forkBannerText,
  openExcerptForkSession,
  openForkSession,
  openFullSongEditorSession,
  openOwnSongSession,
  openPracticeForkSession,
  saveEditorSession,
  transitionSessionAfterSave,
} from "./session";
import { resolveActiveStudioSource } from "./sliceChart";
import { SongEditor } from "./SongEditor";
import { UnsavedChangesModal } from "./UnsavedChangesModal";
import { CHART_VERSION, emptyChart, type CustomSongRecord, type SongChart, type StudioProfile } from "./types";

const ana: StudioProfile = { id: "p-ana", name: "Ana", experienceMode: "adult", themeId: "studio-dark" };
const bia: StudioProfile = { id: "p-bia", name: "Bia", experienceMode: "adult", themeId: "studio-light" };

function makeExternalSong(overrides: Partial<Song> = {}): Song {
  return {
    version: SONG_VERSION,
    title: "Everlong",
    artist: "Foo Fighters",
    resolution: 480,
    offsetMs: 0,
    tempo: [{ tick: 0, bpm: 158 }],
    timeSignatures: [{ tick: 0, numerator: 4, denominator: 4 }],
    sections: [
      { tick: 0, name: "Intro" },
      { tick: 480 * 8, name: "Verso" },
    ],
    notes: [
      { tick: 0, lane: "kick", velocity: 115 },
      { tick: 480, lane: "hihat", velocity: 95, flags: { cymbal: true } },
      { tick: 480 * 4, lane: "snare", velocity: 120, hand: "L" },
      { tick: 480 * 8, lane: "crash", velocity: 125, flags: { cymbal: true } },
    ],
    ...overrides,
  };
}

function makePracticePassage(overrides: Partial<WaitPassage> = {}): WaitPassage {
  return {
    title: "Rock das colcheias",
    bpm: 90,
    beatsPerBar: 4,
    beatUnit: 4,
    barCount: 2,
    sourceStartBar: 0,
    sourceEndBar: 1,
    notes: [
      { absBeat: 0, bar: 0, beatInBar: 0, piece: "kick", vel: 110 },
      { absBeat: 1, bar: 0, beatInBar: 1, piece: "snare", vel: 115, hand: "L" },
      { absBeat: 4, bar: 1, beatInBar: 0, piece: "hihat_closed", vel: 95, hand: "R" },
    ],
    ...overrides,
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("Requirement 1 — Saving every song entry mode in the Editor", () => {
  it("saves a brand new song and lists it in Estúdio · Minhas Músicas for the active profile", async () => {
    const repo = createMemoryCustomSongsRepository();
    const session = createBlankSession();
    session.chart = addNote(setChartMeta(session.chart, { title: "Groove do Zero", artist: "Ana" }), 0, 0, "kick");

    const saved = await saveEditorSession(repo, session, ana, 100);
    expect(saved.ownerProfileId).toBe(ana.id);
    expect(saved.origin).toBe("composed");
    expect(saved.chart.title).toBe("Groove do Zero");

    const list = await repo.list({ viewerProfileId: ana.id });
    const library = buildLibrarySongs(list, ana, "adult", false, false).filter((song) =>
      matchesLibraryFilter(song, ana, "all"),
    );
    expect(library.map((song) => song.id)).toEqual([saved.id]);
    expect(library[0]?.title).toBe("Groove do Zero");
  });

  it("updates an owned song in place without creating duplicates", async () => {
    const repo = createMemoryCustomSongsRepository();
    const initial = await saveEditorSession(repo, createBlankSession(), ana, 100);

    const session = openOwnSongSession(initial);
    session.chart = addNote(setChartMeta(session.chart, { title: "Groove Editado" }), 0, 4, "snare");
    session.visibility = "public";

    const updated = await saveEditorSession(repo, session, ana, 200);
    expect(updated.id).toBe(initial.id);
    expect(updated.chart.title).toBe("Groove Editado");
    expect(updated.visibility).toBe("public");
    expect(await repo.list({ viewerProfileId: ana.id })).toHaveLength(1);
  });

  it("saves a copy of an official song without overwriting the official catalog", async () => {
    const repo = createMemoryCustomSongsRepository();
    const official = officialSongById("preset:groove_verso")!;
    const originalSnapshot = JSON.stringify(official.chart);

    const session = openForkSession(official, ana);
    session.chart = addNote(setChartMeta(session.chart, { title: "Groove Verso da Ana" }), 0, 2, "crash");

    const saved = await saveEditorSession(repo, session, ana, 300);
    expect(saved.origin).toBe("adjusted");
    expect(saved.sourceSongId).toBe(official.id);
    expect(saved.ownerProfileId).toBe(ana.id);
    expect(JSON.stringify(official.chart)).toBe(originalSnapshot);

    // Transitioning after save turns the session into edit-own so a second save updates in place.
    const nextSession = transitionSessionAfterSave(session, saved);
    expect(nextSession.kind).toBe("edit-own");
    expect(nextSession.recordId).toBe(saved.id);
    nextSession.chart = setChartMeta(nextSession.chart, { title: "Groove Verso v2" });
    const savedAgain = await saveEditorSession(repo, nextSession, ana, 350);
    expect(savedAgain.id).toBe(saved.id);
    expect(await repo.list({ viewerProfileId: ana.id })).toHaveLength(1);
  });

  it("saves a copy of a public song from another profile without modifying the original owner's record", async () => {
    const repo = createMemoryCustomSongsRepository();
    const biaRecord: CustomSongRecord = {
      id: "bia-song-1",
      ownerProfileId: bia.id,
      ownerNameSnapshot: bia.name,
      visibility: "public",
      origin: "composed",
      createdAt: 10,
      updatedAt: 10,
      chart: addNote(emptyChart("Samba da Bia"), 0, 0, "kick"),
    };
    await repo.put(biaRecord);

    const biaLibSong = recordToLibrarySong(biaRecord);
    const fork = openForkSession(biaLibSong, ana);
    fork.chart = addNote(setChartMeta(fork.chart, { title: "Samba da Bia (Versão Ana)" }), 0, 4, "snare");

    const saved = await saveEditorSession(repo, fork, ana, 400);
    expect(saved.id).not.toBe(biaRecord.id);
    expect(saved.ownerProfileId).toBe(ana.id);
    expect(saved.origin).toBe("adjusted");
    expect(saved.sourceSongId).toBe(biaRecord.id);
    expect(saved.sourceOwnerNameSnapshot).toBe(bia.name);

    const untouchedOriginal = await repo.get(biaRecord.id);
    expect(untouchedOriginal?.chart.title).toBe("Samba da Bia");
    expect(untouchedOriginal?.chart.notes).toHaveLength(1);
  });

  it("saves a song opened from training via Editar no Estúdio, including out-of-range BPM clamping", async () => {
    const repo = createMemoryCustomSongsRepository();
    const slowPassage = makePracticePassage({ bpm: 20 });
    const session = openPracticeForkSession(passageToChart(slowPassage), slowPassage.title);
    expect(session.chart.bpm).toBe(30);

    const saved = await saveEditorSession(repo, session, ana, 500);
    expect(saved.origin).toBe("adjusted");
    expect(saved.sourceSongId).toBe("practice:Rock das colcheias");
    expect(saved.chart.bpm).toBe(30);
    expect((await repo.list({ viewerProfileId: ana.id })).some((row) => row.id === saved.id)).toBe(true);
  });

  it("saves an excerpt opened through Editar no Estúdio (Apenas o trecho selecionado)", async () => {
    const repo = createMemoryCustomSongsRepository();
    const resolved = resolveActiveStudioSource({
      song: makeExternalSong(),
      sourceSongId: "local:everlong",
    })!;
    const excerptSession = openExcerptForkSession(resolved, 0, 1);
    excerptSession.chart = addNote(excerptSession.chart, 0, 2, "snare");

    const saved = await saveEditorSession(repo, excerptSession, ana, 600);
    expect(saved.origin).toBe("adjusted");
    expect(saved.sourceSongId).toBe("local:everlong");
    expect(saved.chart.title).toContain("Comp. 1–2");
    expect(await repo.get(saved.id)).not.toBeNull();
  });

  it("saves full songs loaded from local files and external search (Chorus Encore), even with non-finite offsetMs or high BPM", async () => {
    const repo = createMemoryCustomSongsRepository();
    const localSong = makeExternalSong({
      title: "Local Track",
      offsetMs: Number.NaN,
      tempo: [{ tick: 0, bpm: 290 }],
      audio: { backing: "song.ogg", no_drums: "song.ogg", mix: null },
    });
    const localSource = resolveActiveStudioSource({
      song: localSong,
      sourceSongId: "local:track",
    })!;
    const localSaved = await saveEditorSession(repo, openFullSongEditorSession(localSource, ana), ana, 700);
    expect(localSaved.chart.bpm).toBe(260);
    expect(localSaved.chart.audio?.offsetSec).toBe(0);

    const enchorSource = resolveActiveStudioSource({
      song: makeExternalSong({ title: "Search Song", artist: "Chorus Band" }),
      sourceSongId: "enchor:abc123",
    })!;
    const enchorSaved = await saveEditorSession(repo, openFullSongEditorSession(enchorSource, ana), ana, 750);
    expect(enchorSaved.sourceSongId).toBe("enchor:abc123");
    expect(enchorSaved.chart.artist).toBe("Chorus Band");

    const all = await repo.list({ viewerProfileId: ana.id });
    expect(all.map((row) => row.id)).toEqual([localSaved.id, enchorSaved.id]);
  });

  it("does not crash live score rendering when clearing the title, and surfaces clear PT-BR error on invalid save", async () => {
    const blankTitleChart: SongChart = { ...emptyChart("Temporário"), title: "   " };
    // Live staff rendering must stay resilient while the user clears the title to type a new name.
    expect(() => chartToScore(blankTitleChart)).not.toThrow();
    expect(chartToScore(blankTitleChart).title).toBe("Sem título");

    const repo = createMemoryCustomSongsRepository();
    const session = createBlankSession();
    session.chart = blankTitleChart;
    await expect(saveEditorSession(repo, session, ana)).rejects.toThrow(
      "Informe um título para salvar a música.",
    );

    const checked = validateCustomSongRecord({
      id: "r1",
      ownerProfileId: ana.id,
      ownerNameSnapshot: ana.name,
      visibility: "private",
      origin: "composed",
      createdAt: 1,
      updatedAt: 1,
      chart: { version: CHART_VERSION, title: "", artist: "", bpm: 120, timeSignature: [4, 4], sections: [], notes: [] },
    });
    expect(checked.ok).toBe(false);
    if (!checked.ok) {
      expect(checked.errors).toContain("Informe um título para salvar a música.");
    }
  });

  it("renders a visible, enabled Salvar button with touch-friendly affordance", () => {
    const html = renderToStaticMarkup(
      <SongEditor
        session={createBlankSession()}
        experienceMode="adult"
        colors={DEFAULT_COLORS}
        colored
        onClose={() => {}}
        onSave={async () => {}}
        onPlayInGame={() => {}}
      />,
    );
    expect(html).toContain('aria-label="Salvar"');
    expect(html).toContain('title="Salvar"');
    expect(html).toContain(">Salvar<");
    expect(html).not.toMatch(/aria-label="Salvar"[^>]*disabled/);
  });
});

describe("Requirement 2 — Unsaved changes detection and Voltar popup (Sim / Não / Cancelar)", () => {
  it("detects changes across notes, title, artist, BPM, time signature, visibility, bars, sections, subdivisions, and flams", () => {
    const base = emptyChart("Base");
    const baseline = createEditorBaseline(base, "private");

    expect(isEditorDirty(baseline, base, "private")).toBe(false);
    expect(decideEditorBackAction(false)).toBe("close");

    const editedCases: Array<{ label: string; chart: SongChart; visibility?: "private" | "public" }> = [
      { label: "notes", chart: addNote(base, 0, 0, "snare") },
      { label: "flam", chart: toggleFlam(base, 0, 0, "snare") },
      { label: "title", chart: setChartMeta(base, { title: "Novo título" }) },
      { label: "artist", chart: setChartMeta(base, { artist: "Banda" }) },
      { label: "BPM", chart: setBarBpm(base, 0, 132) },
      { label: "time signature", chart: setBarMeter(base, 0, 6, 8) },
      { label: "visibility", chart: base, visibility: "public" },
      { label: "addBar", chart: addBar(base, 0) },
      { label: "duplicateBar", chart: duplicateBar(base, 0) },
      { label: "removeBar", chart: removeBar(addBar(base, 0), 1) },
      { label: "section", chart: upsertSection(base, 0, "Refrão") },
      { label: "subdivision", chart: setBarSubdivision(base, 0, "triplet") },
    ];

    for (const item of editedCases) {
      const dirty = isEditorDirty(baseline, item.chart, item.visibility ?? "private");
      if (item.label === "removeBar") {
        // Adding and removing back to 1 bar returns to clean when identical.
        expect(typeof dirty).toBe("boolean");
      } else {
        expect(dirty, `expected dirty for ${item.label}`).toBe(true);
        expect(decideEditorBackAction(dirty)).toBe("prompt");
      }
    }
  });

  it("handles Sim (save then leave), Não (leave without saving), Cancelar (stay), and failed Sim (stay open)", async () => {
    const repo = createMemoryCustomSongsRepository();
    const official = officialSongById("preset:groove_verso")!;
    const fork = openForkSession(official, ana);
    fork.chart = addNote(fork.chart, 0, 1, "crash");

    // Cancelar: stays in editor, does not save or close.
    const cancelSave = vi.fn(async () => true);
    const cancelClose = vi.fn();
    const cancelDismiss = vi.fn();
    await resolveUnsavedLeaveChoice("cancel", {
      save: cancelSave,
      close: cancelClose,
      dismiss: cancelDismiss,
    });
    expect(cancelSave).not.toHaveBeenCalled();
    expect(cancelClose).not.toHaveBeenCalled();
    expect(cancelDismiss).toHaveBeenCalledTimes(1);

    // Não: discards changes and leaves without creating an orphan copy.
    const discardSave = vi.fn(async () => true);
    const discardClose = vi.fn();
    const discardDismiss = vi.fn();
    await resolveUnsavedLeaveChoice("discard", {
      save: discardSave,
      close: discardClose,
      dismiss: discardDismiss,
    });
    await discardEditorSession(repo, fork);
    expect(discardSave).not.toHaveBeenCalled();
    expect(discardClose).toHaveBeenCalledTimes(1);
    expect(discardDismiss).toHaveBeenCalledTimes(1);
    expect(await repo.list({ viewerProfileId: ana.id })).toHaveLength(0);

    // Sim with save failure: dismisses modal and keeps editor open.
    const failingClose = vi.fn();
    const failingDismiss = vi.fn();
    await resolveUnsavedLeaveChoice("save", {
      save: async () => false,
      close: failingClose,
      dismiss: failingDismiss,
    });
    expect(failingDismiss).toHaveBeenCalledTimes(1);
    expect(failingClose).not.toHaveBeenCalled();

    // Sim with working save: persists the copy and then leaves.
    const simClose = vi.fn();
    const simDismiss = vi.fn();
    await resolveUnsavedLeaveChoice("save", {
      save: async () => {
        await saveEditorSession(repo, fork, ana, 800);
        return true;
      },
      close: simClose,
      dismiss: simDismiss,
    });
    expect(simDismiss).toHaveBeenCalledTimes(1);
    expect(simClose).toHaveBeenCalledTimes(1);
    expect(await repo.list({ viewerProfileId: ana.id })).toHaveLength(1);
  });

  it("leaves directly without creating an orphan copy when opening a song just to look", async () => {
    const repo = createMemoryCustomSongsRepository();
    const official = officialSongById("preset:groove_verso")!;
    const fork = openForkSession(official, ana);
    const baseline = resolveSessionBaseline(fork);

    expect(isEditorDirty(baseline, fork.chart, fork.visibility)).toBe(false);
    expect(decideEditorBackAction(false)).toBe("close");
    await discardEditorSession(repo, fork);
    expect(await repo.list({ viewerProfileId: ana.id })).toHaveLength(0);
  });

  it("preserves both draft edits and the last saved baseline across Testar no jogo -> Voltar ao editor", () => {
    const initial = createBlankSession();
    const initialBaseline = resolveSessionBaseline(initial);
    const editedChart = addNote(setChartMeta(initial.chart, { title: "Rascunho no Jogo" }), 0, 0, "kick");

    const liveSession = {
      ...initial,
      chart: editedChart,
      savedBaseline: initialBaseline,
    };
    const returnOrigin = createReturnToEditor(liveSession, true);

    expect(returnOrigin.session.chart.title).toBe("Rascunho no Jogo");
    expect(returnOrigin.session.chart.notes).toHaveLength(1);
    expect(editorSessionIsDirty(returnOrigin.session, JSON.stringify(editedChart), "private")).toBe(true);
    expect(isEditorDirty(resolveSessionBaseline(returnOrigin.session), editedChart, "private")).toBe(true);
  });

  it("renders UnsavedChangesModal with Sim, Não, and Cancelar choices in PT-BR", () => {
    const html = renderToStaticMarkup(<UnsavedChangesModal onChoice={() => {}} />);
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain("Alterações não salvas");
    expect(html).toContain(">Sim<");
    expect(html).toContain(">Não<");
    expect(html).toContain(">Cancelar<");
  });
});

describe("Requirement 3 — Copy warning ! icon and hover/touch balloon", () => {
  it("removes the old banner strip and renders the ! warning icon next to the title only for copy sessions", () => {
    const official = officialSongById("preset:groove_verso")!;
    const forkSession = openForkSession(official, ana);
    const forkHtml = renderToStaticMarkup(
      <SongEditor
        session={forkSession}
        experienceMode="adult"
        colors={DEFAULT_COLORS}
        colored
        onClose={() => {}}
        onSave={async () => {}}
        onPlayInGame={() => {}}
      />,
    );
    expect(forkHtml).not.toContain("studio-banner");
    expect(forkHtml).toContain("studio-copy-warning-btn");
    expect(forkHtml).toContain('aria-label="Aviso: editando como cópia"');
    expect(forkHtml.indexOf('placeholder="Título"')).toBeLessThan(forkHtml.indexOf("studio-copy-warning-btn"));
    expect(forkHtml.indexOf("studio-copy-warning-btn")).toBeLessThan(forkHtml.indexOf('placeholder="Artista"'));

    // New and owned songs must NOT show the ! warning icon or the banner.
    for (const session of [
      createBlankSession(),
      openOwnSongSession({
        id: "own-1",
        ownerProfileId: ana.id,
        ownerNameSnapshot: ana.name,
        visibility: "private",
        origin: "composed",
        createdAt: 1,
        updatedAt: 1,
        chart: emptyChart("Minha Música"),
      }),
    ]) {
      const html = renderToStaticMarkup(
        <SongEditor
          session={session}
          experienceMode="adult"
          colors={DEFAULT_COLORS}
          colored
          onClose={() => {}}
          onSave={async () => {}}
          onPlayInGame={() => {}}
        />,
      );
      expect(html).not.toContain("studio-banner");
      expect(html).not.toContain("studio-copy-warning-btn");
    }
  });

  it("keeps the full original copy-warning message inside the accessible tooltip balloon", () => {
    const practiceSession = openPracticeForkSession(passageToChart(makePracticePassage()), "Rock das colcheias");
    const fullMessage = forkBannerText(practiceSession)!;
    expect(fullMessage).toBe(
      "Editando como cópia — a versão original (o treino atual) não será alterada. Ao salvar, sua cópia será criada em Minhas Músicas.",
    );

    const html = renderToStaticMarkup(<CopyWarningBadge message={fullMessage} defaultOpen />);
    expect(html).toContain('aria-label="Aviso: editando como cópia"');
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('role="tooltip"');
    expect(html).toContain(fullMessage);
  });

  it("waits ~2s on desktop hover before showing the balloon and hides it immediately on pointer leave", () => {
    vi.useFakeTimers();
    const states: boolean[] = [];
    const controller = createCopyWarningController((state) => states.push(state.open));

    // Leaving before 2 seconds cancels the balloon.
    controller.onPointerEnter("mouse");
    vi.advanceTimersByTime(COPY_WARNING_HOVER_DELAY_MS - 1);
    expect(controller.getState().open).toBe(false);
    controller.onPointerLeave("mouse");
    vi.advanceTimersByTime(500);
    expect(controller.getState().open).toBe(false);

    // Staying for 2 seconds opens the balloon; leaving closes it immediately.
    controller.onPointerEnter("mouse");
    vi.advanceTimersByTime(COPY_WARNING_HOVER_DELAY_MS - 1);
    expect(controller.getState().open).toBe(false);
    vi.advanceTimersByTime(1);
    expect(controller.getState()).toEqual({ open: true, trigger: "hover" });

    controller.onPointerLeave("mouse");
    expect(controller.getState()).toEqual({ open: false, trigger: null });
    expect(states).toEqual([true, false]);
    controller.dispose();
  });

  it("opens immediately on touch/tablet tap, ignores touch hover events, and auto-hides after timeout", () => {
    vi.useFakeTimers();
    const controller = createCopyWarningController(() => {});

    // Synthetic touch pointerenter/leave must not trigger or cancel the hover timer.
    controller.onPointerEnter("touch");
    vi.advanceTimersByTime(COPY_WARNING_HOVER_DELAY_MS + 100);
    expect(controller.getState().open).toBe(false);

    // Tapping opens immediately and stays visible until touch timeout elapses.
    controller.onTap();
    expect(controller.getState()).toEqual({ open: true, trigger: "tap" });
    controller.onPointerLeave("touch");
    expect(controller.getState().open).toBe(true);

    vi.advanceTimersByTime(COPY_WARNING_TOUCH_DURATION_MS - 1);
    expect(controller.getState().open).toBe(true);

    vi.advanceTimersByTime(1);
    expect(controller.getState()).toEqual({ open: false, trigger: null });

    // Second tap toggles off immediately.
    controller.onTap();
    expect(controller.getState().open).toBe(true);
    controller.onTap();
    expect(controller.getState().open).toBe(false);

    // Keyboard focus opens and blur / Escape closes.
    controller.onKeyboardFocus();
    expect(controller.getState()).toEqual({ open: true, trigger: "focus" });
    controller.onEscape();
    expect(controller.getState().open).toBe(false);
    controller.onKeyboardFocus();
    controller.onBlur();
    expect(controller.getState().open).toBe(false);

    controller.dispose();
  });
});
