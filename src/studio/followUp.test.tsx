import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_COLORS } from "../pieces/colors";
import { EXTRA_STAGE_ID, EXTRA_STAGE_TITLE } from "../score/finalBoss";
import { SONG_VERSION, type Song } from "../song/types";
import { themeCssVariables } from "../theme/applyTheme";
import { getAllThemes } from "../theme/themeRegistry";
import { WaitModeHeader } from "../ui/wait/WaitModeHeader";
import { buildLibrarySongs, matchesLibraryFilter, officialLibrarySongs } from "./catalog";
import { createMemoryCustomSongsRepository } from "./customSongsStorage";
import { EditScopeModal } from "./EditScopeModal";
import { GeminiKeyModal } from "./GeminiKeyModal";
import { MySongsLibrary } from "./MySongsLibrary";
import { openExcerptForkSession, openFullSongEditorSession } from "./session";
import { decideEditInStudioEntry, resolveActiveStudioSource, sliceChartByBars } from "./sliceChart";
import { SongEditor } from "./SongEditor";
import { CHART_VERSION, chartBarCount, type CustomSongRecord, type SongChart, type StudioProfile } from "./types";

const ana: StudioProfile = { id: "p-ana", name: "Ana", experienceMode: "adult", themeId: "studio-dark" };
const bia: StudioProfile = { id: "p-bia", name: "Bia", experienceMode: "adult", themeId: "studio-light" };

function hexLuminance(hex: string): number {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const linear = [r, g, b].map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!;
}

function contrastRatio(bg: string, fg: string): number {
  const l1 = hexLuminance(bg);
  const l2 = hexLuminance(fg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function makeSixBarChart(): SongChart {
  return {
    version: CHART_VERSION,
    title: "Sad But True",
    artist: "Metallica",
    bpm: 120,
    timeSignature: [4, 4],
    audio: {
      drumlessUrl: "blob:https://example.local/drumless",
      fullMixUrl: "blob:https://example.local/fullmix",
      offsetSec: 1.25,
    },
    sections: [
      { id: "sec_intro", name: "Intro", type: "groove", startBar: 0, endBar: 1 },
      { id: "sec_verse", name: "Verso", type: "groove", startBar: 2, endBar: 4 },
      { id: "sec_outro", name: "Final", type: "fill", startBar: 5, endBar: 5 },
    ],
    notes: [
      { id: "n0", timeSec: 1.25, bar: 0, beat: 0, voice: "kick", velocity: 112 },
      { id: "n1", timeSec: 3.25, bar: 1, beat: 0, voice: "kick", velocity: 115 },
      { id: "n2", timeSec: 3.25, bar: 1, beat: 0, voice: "hihat_closed", velocity: 98, hand: "R" },
      { id: "n3", timeSec: 3.75, bar: 1, beat: 1, voice: "snare", velocity: 122, hand: "L", graceHand: "R" },
      { id: "n4", timeSec: 5.25, bar: 2, beat: 0, voice: "hihat_closed", velocity: 90 },
      { id: "n5", timeSec: 5.75, bar: 2, beat: 1, voice: "snare", velocity: 110, hand: "L" },
      { id: "n6", timeSec: 7.25, bar: 3, beat: 0, voice: "kick", velocity: 118 },
      { id: "n7", timeSec: 7.75, bar: 3, beat: 1, voice: "tom_high", velocity: 105, graceHand: "L" },
      { id: "n8", timeSec: 9.25, bar: 4, beat: 0, voice: "crash", velocity: 125, hand: "R" },
    ],
  };
}

function makeRecord(overrides: Partial<CustomSongRecord> = {}): CustomSongRecord {
  return {
    id: overrides.id ?? "rec-1",
    ownerProfileId: overrides.ownerProfileId ?? ana.id,
    ownerNameSnapshot: overrides.ownerNameSnapshot ?? ana.name,
    visibility: overrides.visibility ?? "private",
    origin: overrides.origin ?? "composed",
    createdAt: 100,
    updatedAt: 100,
    chart: overrides.chart ?? makeSixBarChart(),
    ...overrides,
  };
}

describe("A. Estúdio · Minhas Músicas custom-only catalog & filter pill contrast", () => {
  it("contains no official songs and hides locked Apex Strike for a new profile", () => {
    const songs = buildLibrarySongs([], ana, "adult", false, false).filter((song) =>
      matchesLibraryFilter(song, ana, "all"),
    );
    expect(songs).toHaveLength(0);

    // Even if officialLibrarySongs is inspected directly, locked Apex Strike stays hidden.
    const lockedOfficial = officialLibrarySongs("adult", false);
    expect(lockedOfficial.some((s) => s.id === EXTRA_STAGE_ID || s.title === EXTRA_STAGE_TITLE)).toBe(false);
    const unlockedOfficial = officialLibrarySongs("adult", true);
    expect(unlockedOfficial.some((s) => s.id === EXTRA_STAGE_ID)).toBe(true);
  });

  it("shows only custom records permitted for the active profile (own + public from others)", () => {
    const records = [
      makeRecord({ id: "ana-priv", ownerProfileId: ana.id, visibility: "private", origin: "composed" }),
      makeRecord({ id: "ana-adj", ownerProfileId: ana.id, visibility: "private", origin: "adjusted" }),
      makeRecord({ id: "bia-pub", ownerProfileId: bia.id, ownerNameSnapshot: bia.name, visibility: "public", origin: "imported" }),
      makeRecord({ id: "bia-priv", ownerProfileId: bia.id, ownerNameSnapshot: bia.name, visibility: "private", origin: "composed" }),
    ];

    const visible = buildLibrarySongs(records, ana, "adult", false, false).filter((song) =>
      matchesLibraryFilter(song, ana, "all"),
    );
    expect(visible.map((s) => s.id)).toEqual(["ana-priv", "ana-adj", "bia-pub"]);
    expect(visible.every((s) => !s.official)).toBe(true);
  });

  it("renders a clean empty state with quick actions + Nova música and Importar JSON", () => {
    const html = renderToStaticMarkup(
      <MySongsLibrary
        profile={ana}
        songs={[]}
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
    expect(html).toContain("studio-empty-state");
    expect(html).toContain("Nova música");
    expect(html).toContain("Importar JSON");
    expect(html).not.toContain("Oficial");
    expect(html).not.toContain("Apex Strike");
  });

  it("shows only the device-scoped empty message on empty Públicas (outros perfis) tab without create/import buttons", () => {
    const html = renderToStaticMarkup(
      <MySongsLibrary
        profile={ana}
        songs={[]}
        filter="public-others"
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
    expect(html).toContain("Não há publicações dos outros usuários desse dispositivo");
    expect(html).not.toContain("Nenhuma música salva ainda");
    expect(html).not.toContain("Nova música");
    expect(html).not.toContain("Importar JSON");
  });

  it("renders GeminiKeyModal as a centered popup dialog with dark backdrop and close button", () => {
    const html = renderToStaticMarkup(<GeminiKeyModal onClose={() => {}} />);
    expect(html).toContain("studio-key-backdrop");
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('aria-label="Fechar"');
    expect(html).toContain("gemini-3.5-flash-lite");
  });

  it("defines explicit --dt-controls-tab-* tokens with >= 4.5:1 contrast across all 4 themes", () => {
    const themes = getAllThemes();
    expect(themes.length).toBeGreaterThanOrEqual(4);
    for (const theme of themes) {
      const vars = themeCssVariables(theme);
      expect(vars["--dt-controls-tab-active-bg"]).toBe(theme.controls.tabActiveBg);
      expect(vars["--dt-controls-tab-active-text"]).toBe(theme.controls.tabActiveText);
      expect(vars["--dt-controls-tab-inactive-bg"]).toBe(theme.controls.tabInactiveBg);
      expect(vars["--dt-controls-tab-inactive-text"]).toBe(theme.controls.tabInactiveText);

      const activeRatio = contrastRatio(theme.controls.tabActiveBg, theme.controls.tabActiveText);
      const inactiveRatio = contrastRatio(theme.controls.tabInactiveBg, theme.controls.tabInactiveText);
      expect(activeRatio, `${theme.id} active tab contrast`).toBeGreaterThanOrEqual(4.5);
      expect(inactiveRatio, `${theme.id} inactive tab contrast`).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("B. Editar no Estúdio resolves custom and external in-memory songs without silent failure", () => {
  it("resolves an external Chorus Encore / in-memory Song with full notes, sections, BPM, and bars", () => {
    const externalSong: Song = {
      version: SONG_VERSION,
      title: "Sad But True",
      artist: "Metallica",
      resolution: 480,
      offsetMs: 0,
      tempo: [{ tick: 0, bpm: 89 }],
      timeSignatures: [{ tick: 0, numerator: 4, denominator: 4 }],
      sections: [
        { tick: 0, name: "Intro" },
        { tick: 480 * 16, name: "Verse 1" },
      ],
      notes: [
        { tick: 0, lane: "kick", velocity: 110 },
        { tick: 480 * 4, lane: "snare", velocity: 120, hand: "L", graceHand: "R" },
        { tick: 480 * 20, lane: "crash", velocity: 125, flags: { cymbal: true } },
      ],
    };

    const resolved = resolveActiveStudioSource({
      song: externalSong,
      presetId: "groove_verso",
      sourceSongId: "enchor:deadbeef",
    });
    expect(resolved).not.toBeNull();
    expect(resolved?.title).toBe("Sad But True");
    expect(resolved?.artist).toBe("Metallica");
    expect(resolved?.chart.bpm).toBe(89);
    expect(resolved?.chart.notes).toHaveLength(3);
    expect(chartBarCount(resolved!.chart)).toBe(6);
    expect(resolved?.sourceSongId).toBe("enchor:deadbeef");
  });

  it("resolves a custom Studio song and preserves ownership metadata", () => {
    const record = makeRecord({ id: "own-99", ownerProfileId: ana.id });
    const resolved = resolveActiveStudioSource({
      studioSong: {
        id: record.id,
        official: false,
        ownerProfileId: ana.id,
        visibility: "private",
        title: record.chart.title,
        artist: record.chart.artist,
        bpm: record.chart.bpm,
        barCount: chartBarCount(record.chart),
        ownerName: ana.name,
        origin: "composed",
        chart: record.chart,
        record,
      },
    });
    expect(resolved).not.toBeNull();
    expect(resolved?.ownedRecord?.id).toBe("own-99");
  });

  it("returns null cleanly (so caller can display PT-BR toast) when no chart is loaded", () => {
    const resolved = resolveActiveStudioSource({
      studioSong: null,
      song: null,
      score: null,
      presetId: null,
      fallbackPassage: null,
    });
    expect(resolved).toBeNull();
  });

  it("renders the Editar no Estúdio button in WaitModeHeader and passes onClick cleanly", () => {
    const spy = vi.fn();
    const html = renderToStaticMarkup(
      <WaitModeHeader
        title="Metallica — Sad But True"
        barRangeLabel="Comp. 1–6"
        status="briefing"
        bpm={89}
        metronome
        difficulty="intermediate"
        chordMode="together"
        startMode="count-in"
        noteStyle="instruments"
        theme="studio-dark"
        onBack={() => {}}
        onTogglePlay={() => {}}
        onRestart={() => {}}
        onBpmDelta={() => {}}
        onBpmReset={() => {}}
        onToggleMetronome={() => {}}
        onDifficulty={() => {}}
        onChordMode={() => {}}
        onStartMode={() => {}}
        onNoteStyle={() => {}}
        onEditInStudio={spy}
      />,
    );
    expect(html).toContain("Editar no Estúdio");
    expect(html).toContain("wm-edit-studio");
  });
});

describe("C. sliceChartByBars, scope modal, and full-song startBar focus", () => {
  it("slices Comp. 2–4 (bars 1..3) into exactly 3 reindexed bars with monotonic timeSec from 0.0s without mutating original", () => {
    const original = makeSixBarChart();
    const originalSnapshot = JSON.stringify(original);

    const sliced = sliceChartByBars(original, 1, 3);

    // Original must never be mutated.
    expect(JSON.stringify(original)).toBe(originalSnapshot);

    // Exactly 3 bars, reindexed 0..2.
    expect(chartBarCount(sliced)).toBe(3);
    expect(sliced.title).toBe("Sad But True (Comp. 2–4)");
    expect(sliced.artist).toBe("Metallica");
    expect(sliced.notes.every((n) => n.bar >= 0 && n.bar <= 2)).toBe(true);
    expect(new Set(sliced.notes.map((n) => n.bar))).toEqual(new Set([0, 1, 2]));

    // Monotonic timeSec starting at 0.0s.
    expect(sliced.notes[0]?.timeSec).toBe(0);
    for (let i = 1; i < sliced.notes.length; i++) {
      expect(sliced.notes[i]!.timeSec).toBeGreaterThanOrEqual(sliced.notes[i - 1]!.timeSec);
    }

    // Preserves velocity, flam (graceHand), and existing hand; fills missing hand on non-kick; never puts hand on kick.
    const snareBar0 = sliced.notes.find((n) => n.bar === 0 && n.voice === "snare");
    expect(snareBar0?.velocity).toBe(122);
    expect(snareBar0?.hand).toBe("L");
    expect(snareBar0?.graceHand).toBe("R");

    const hihatBar1 = sliced.notes.find((n) => n.bar === 1 && n.voice === "hihat_closed");
    expect(hihatBar1?.hand === "R" || hihatBar1?.hand === "L").toBe(true);

    const tomBar2 = sliced.notes.find((n) => n.bar === 2 && n.voice === "tom_high");
    expect(tomBar2?.graceHand).toBe("L");
    expect(tomBar2?.velocity).toBe(105);
    expect(tomBar2?.hand === "R" || tomBar2?.hand === "L").toBe(true);

    const kicks = sliced.notes.filter((n) => n.voice === "kick");
    expect(kicks.length).toBeGreaterThanOrEqual(2);
    expect(kicks.every((n) => n.hand == null && n.graceHand == null)).toBe(true);

    // Detaches full-song audio URLs so audio never plays out of sync.
    expect(sliced.audio).toBeUndefined();

    // Sections adjusted to 0..2.
    expect(sliced.sections.length).toBeGreaterThan(0);
    expect(sliced.sections[0]?.startBar).toBe(0);
    expect(sliced.sections[sliced.sections.length - 1]?.endBar).toBe(2);
  });

  it("opens an excerpt session as copy-on-save adjusted without writing to storage", async () => {
    const repo = createMemoryCustomSongsRepository();
    const chart = makeSixBarChart();
    const session = openExcerptForkSession(
      {
        chart,
        title: chart.title,
        artist: chart.artist,
        displayTitle: "Metallica — Sad But True",
        sourceSongId: "enchor:123",
        sourceAuthorLabel: "Metallica",
      },
      0,
      5,
    );
    expect(session.kind).toBe("fork");
    expect(session.recordId).toBeNull();
    expect(session.origin).toBe("adjusted");
    expect(session.sourceSongId).toBe("enchor:123");
    expect(session.initialBar).toBe(0);
    expect(session.chart.title).toBe("Sad But True (Comp. 1–6)");
    expect(await repo.list({ viewerProfileId: ana.id })).toHaveLength(0);
  });

  it("opens Música inteira focused on startBar in copy-on-save mode without mutating original or persisting", async () => {
    const repo = createMemoryCustomSongsRepository();
    const original = makeSixBarChart();
    const snapshot = JSON.stringify(original);
    const session = openFullSongEditorSession(
      {
        chart: original,
        title: original.title,
        artist: original.artist,
        displayTitle: "Metallica — Sad But True",
        sourceSongId: "enchor:123",
        sourceAuthorLabel: "Metallica",
      },
      ana,
      3,
    );

    expect(session.kind).toBe("fork");
    expect(session.recordId).toBeNull();
    expect(session.initialBar).toBe(3);
    expect(chartBarCount(session.chart)).toBe(6);
    expect(JSON.stringify(original)).toBe(snapshot);
    expect(await repo.list({ viewerProfileId: ana.id })).toHaveLength(0);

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
    expect(html).toContain('data-active-bar="3"');
  });

  it("renders EditScopeModal with excerpt and full options plus Cancelar", () => {
    const html = renderToStaticMarkup(
      <EditScopeModal
        songLabel="Metallica — Sad But True"
        startBar={0}
        endBar={5}
        onSelect={() => {}}
        onClose={() => {}}
      />,
    );
    expect(html).toContain("O que você quer abrir no Editor?");
    expect(html).toContain("Apenas o trecho selecionado (Comp. 1–6)");
    expect(html).toContain("Música inteira (Metallica — Sad But True)");
    expect(html).toContain("Cancelar");
  });

  it("prompts the scope modal when a bar selection is active and skips it when there is none", () => {
    expect(decideEditInStudioEntry(null)).toEqual({ action: "open-full" });
    expect(decideEditInStudioEntry(undefined)).toEqual({ action: "open-full" });
    expect(decideEditInStudioEntry({ start: 5, end: 0 })).toEqual({
      action: "prompt-scope",
      startBar: 0,
      endBar: 5,
    });
    expect(decideEditInStudioEntry({ start: 1, end: 3 })).toEqual({
      action: "prompt-scope",
      startBar: 1,
      endBar: 3,
    });
  });
});
