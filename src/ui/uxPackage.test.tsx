import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { emptyBook } from "../input/bindings";
import { DEFAULT_JUDGE_DIFFICULTY } from "../judge/difficulty";
import { computePerspectiveHudSlot } from "../layout/perspectiveHudSlot";
import { computeViewportLayoutBudget } from "../layout/viewportBudget";
import { getHighwayTrapezoid } from "../render/arcadePads";
import { emptyHud } from "./emptyHud";
import { PerspectiveMascotHud, PlayOverlay } from "./PlayOverlay";
import { DEFAULT_COLORS } from "../pieces/colors";
import { defaultGlobalSettings } from "../prefs/globalSettings";
import { defaultPrefs } from "../profiles/prefs";
import { themeHasAnimations, resolveCustomSheetPaper } from "../theme/themes";
import { emptyLoop } from "../train/loop";
import { summaryMascotExpression } from "./mascot/mood";
import { PlayTopBar } from "./PlayTopBar";
import { SettingsDialog } from "./SettingsDialog";
import { SheetView } from "./SheetView";
import { SummaryModal } from "./SummaryModal";
import { WaitModeHeader } from "./wait/WaitModeHeader";

function baseSettingsProps() {
  return {
    profileName: "Liz",
    mascotId: "liz" as const,
    experienceMode: "kids" as const,
    theme: "kids-sky" as const,
    startMode: "silence" as const,
    zoom: 1.2,
    laneLayout: "song" as const,
    colored: true,
    pro: false,
    countIn: "classic" as const,
    countInAnimation: true,
    showSideMascot: true,
    noteParticles: true,
    themeAnimations: true,
    streakGlow: true,
    sheetBgColor: null,
    regionChoice: "auto" as const,
    regionLabel: "Brasil",
    regionAutomatic: false,
    festivity: "off" as const,
    judgeDifficulty: "mamae" as const,
    useUniversalStickingNotation: true,
    leftHanded: false,
    autoStickingDefault: false,
    showGrooveCard: true,
    bindingBook: emptyBook(),
    globalSettings: defaultGlobalSettings(),
    midiDevices: [],
    midiSelectedId: "",
    midiStatus: "disconnected" as const,
    midiMonitor: "MIDI: —",
    lastMidiEvent: null,
    profileCount: 1,
    onProfileName: () => {},
    onMascot: () => {},
    onExperienceMode: () => {},
    onTheme: () => {},
    onStartMode: () => {},
    onZoom: () => {},
    onLaneLayout: () => {},
    onColored: () => {},
    onPro: () => {},
    onCountIn: () => {},
    onCountInAnimation: () => {},
    onShowSideMascot: () => {},
    onNoteParticles: () => {},
    onThemeAnimations: () => {},
    onStreakGlow: () => {},
    onSheetBgColor: () => {},
    onRegion: () => {},
    onFestivity: () => {},
    onJudgeDifficulty: () => {},
    onUniversalStickingNotation: () => {},
    onLeftHanded: () => {},
    onAutoStickingDefault: () => {},
    onShowGrooveCard: () => {},
    onSelectMidiDevice: () => {},
    onRefreshMidiDevices: () => {},
    onPatchGlobalMidi: () => {},
    onPatchGlobalAudio: () => {},
    onPatchGlobalSystem: () => {},
    onTestMetronome: () => {},
    onTestSound: () => {},
    onExportBackup: () => {},
    onImportBackup: () => ({ ok: true, message: "" }),
    onClearCache: async () => ({ clearedStems: true, clearedModel: true }),
    onClose: () => {},
  };
}

describe("Settings 4-tab layout & profile visual defaults", () => {
  it("sets playful visual defaults ON for kids profiles and OFF for adult profiles", () => {
    const kid = defaultPrefs("kid");
    expect(kid.showSideMascot).toBe(true);
    expect(kid.countInAnimation).toBe(true);
    expect(kid.noteParticles).toBe(true);
    expect(kid.themeAnimations).toBe(true);
    expect(kid.streakGlow).toBe(true);
    expect(kid.sheetBgColor).toBeNull();

    const adult = defaultPrefs("adult");
    expect(adult.showSideMascot).toBe(false);
    expect(adult.countInAnimation).toBe(false);
    expect(adult.noteParticles).toBe(false);
    expect(adult.themeAnimations).toBe(false);
    expect(adult.streakGlow).toBe(false);
    expect(adult.sheetBgColor).toBeNull();
  });

  it("renders 4 tabs in order (Jogabilidade, Visual, Dispositivo, Perfil) with fixed tab bar outside scroll and restores track display on Visual", () => {
    const gameplayHtml = renderToStaticMarkup(<SettingsDialog {...baseSettingsProps()} />);
    const idxGameplay = gameplayHtml.indexOf(">Jogabilidade<");
    const idxVisual = gameplayHtml.indexOf(">Visual<");
    const idxDevice = gameplayHtml.indexOf(">Dispositivo<");
    const idxProfile = gameplayHtml.indexOf(">Perfil<");
    expect(idxGameplay).toBeGreaterThan(-1);
    expect(idxVisual).toBeGreaterThan(idxGameplay);
    expect(idxDevice).toBeGreaterThan(idxVisual);
    expect(idxProfile).toBeGreaterThan(idxDevice);

    // Tab bar must live outside the scrollable panel body
    const idxTabsBar = gameplayHtml.indexOf("settings-tabs-bar");
    const idxScrollBody = gameplayHtml.indexOf("settings-tab-scroll");
    expect(idxTabsBar).toBeGreaterThan(-1);
    expect(idxScrollBody).toBeGreaterThan(idxTabsBar);
    expect(idxProfile).toBeLessThan(idxScrollBody);

    expect(gameplayHtml).toContain("Notação universal");
    expect(gameplayHtml).toContain("Modo Pro");
    expect(gameplayHtml).not.toContain("Atalhos de teclado");
    expect(gameplayHtml).not.toContain("Exibição de trilhas");

    const profileHtml = renderToStaticMarkup(<SettingsDialog {...baseSettingsProps()} initialTab="profile" />);
    // Theme picker must NOT be on Perfil tab
    expect(profileHtml).not.toContain('data-component="theme-picker"');

    const visualSkyHtml = renderToStaticMarkup(
      <SettingsDialog {...baseSettingsProps()} initialTab="visual" theme="kids-sky" />,
    );
    expect(visualSkyHtml).toContain('data-component="theme-picker"');
    expect(visualSkyHtml).toContain("Exibição de trilhas");
    expect(visualSkyHtml).toContain("Exibir apenas as trilhas da música");
    expect(visualSkyHtml).toContain("Seguir configuração do meu dispositivo");
    expect(visualSkyHtml).toContain("Mascote ao lado");
    expect(visualSkyHtml).toContain("Mascote no count-in");
    expect(visualSkyHtml).toContain("Estrelinhas/partículas junto das notas");
    expect(visualSkyHtml).toContain("Animações do tema");
    expect(visualSkyHtml).toContain("Brilho nas trilhas (Modo Rock / Streak Glow)");
    expect(visualSkyHtml).toContain("Cor de fundo da partitura");
    expect(visualSkyHtml).toContain("Usar padrão do tema");
    expect(themeHasAnimations("kids-sky")).toBe(true);
    expect(themeHasAnimations("studio-dark")).toBe(false);

    // Theme animations checkbox must be disabled on themes without animations
    const visualDarkHtml = renderToStaticMarkup(
      <SettingsDialog {...baseSettingsProps()} initialTab="visual" theme="studio-dark" />,
    );
    expect(visualDarkHtml).toContain("Indisponível para");
    expect(visualDarkHtml).toContain("is-disabled");

    const deviceHtml = renderToStaticMarkup(<SettingsDialog {...baseSettingsProps()} initialTab="device" />);
    expect(deviceHtml).toContain("Saída de áudio e latência");
    expect(deviceHtml).toContain("data-build-stamp=");

    const deviceKbdHtml = renderToStaticMarkup(
      <SettingsDialog {...baseSettingsProps()} initialTab="device" initialDeviceSubTab="keyboard" />,
    );
    expect(deviceKbdHtml).toContain("Atalhos de teclado");
  });

  it("places Adult/Pro HUD telemetry strictly below combo and prevents duplicate overlay overlap when PerspectiveMascotHud is active", () => {
    const hud = { ...emptyHud, score: 1200, combo: 14, mult: 2, accuracy: 96, perfect: 12, good: 2, miss: 0, msText: "Δ 0 ms" };
    const slot = computePerspectiveHudSlot({
      trapezoid: getHighwayTrapezoid(1366, 740, 6),
      stageWidth: 1366,
      stageHeight: 740,
    });

    const perspectiveHtml = renderToStaticMarkup(
      <PerspectiveMascotHud
        id="daddy"
        expression="animated"
        meter={75}
        combo={hud.combo}
        score={hud.score}
        slot={slot}
        pro
        hud={hud}
      />,
    );
    const mascotIdx = perspectiveHtml.indexOf("stage-mascot");
    const comboIdx = perspectiveHtml.indexOf('data-hud-block="combo"');
    const telemetryIdx = perspectiveHtml.indexOf('data-hud-block="telemetry"');
    expect(mascotIdx).toBeGreaterThan(-1);
    expect(comboIdx).toBeGreaterThan(mascotIdx);
    expect(telemetryIdx).toBeGreaterThan(comboIdx);
    expect(perspectiveHtml).toContain("timing-gauge");
    expect(perspectiveHtml).toContain("Δ 0 ms");

    // When PerspectiveMascotHud owns the corner, PlayOverlay must not render overlapping telemetry/combo
    const suppressedOverlay = renderToStaticMarkup(
      <PlayOverlay
        hud={hud}
        pro
        anchor="spread"
        experienceMode="adult"
        theme="studio-dark"
        mascot={null}
        expression="animated"
        meter={75}
        hideCombo
        hudMode="perspective-corner"
      />,
    );
    expect(suppressedOverlay).not.toContain('data-hud-block="combo"');
    expect(suppressedOverlay).not.toContain('data-hud-block="telemetry"');

    // When PerspectiveMascotHud is off, PlayOverlay places telemetry cleanly below combo
    const standaloneOverlay = renderToStaticMarkup(
      <PlayOverlay
        hud={hud}
        pro
        anchor="spread"
        experienceMode="adult"
        theme="studio-dark"
        mascot={null}
        expression="normal"
        meter={50}
        hideCombo={false}
        hudMode="edge-dock"
      />,
    );
    expect(standaloneOverlay.indexOf('data-hud-block="telemetry"')).toBeGreaterThan(
      standaloneOverlay.indexOf('data-hud-block="combo"'),
    );
  });

  it("computes readable ink automatically for custom light and dark sheet background colors", () => {
    expect(resolveCustomSheetPaper(null)).toBeNull();
    expect(resolveCustomSheetPaper("#0f172a")?.ink).toBe("#f1f5f9");
    expect(resolveCustomSheetPaper("#fef9ef")?.ink).toBe("#10243f");
  });
});

describe("Summary modal contrast & mascot mood rules", () => {
  it("forces frustrated mood strictly below 10% accuracy and uses standard bands from 10% upward", () => {
    expect(summaryMascotExpression(0)).toBe("frustrated");
    expect(summaryMascotExpression(9)).toBe("frustrated");
    expect(summaryMascotExpression(9.9)).toBe("frustrated");
    expect(summaryMascotExpression(10)).toBe("nervous");
    expect(summaryMascotExpression(29)).toBe("nervous");
    expect(summaryMascotExpression(50)).toBe("normal");
    expect(summaryMascotExpression(75)).toBe("animated");
    expect(summaryMascotExpression(95)).toBe("rock");
  });

  it("renders high-contrast semantic cards and shows active mascot with frustrated mood when accuracy < 10%", () => {
    const html = renderToStaticMarkup(
      <SummaryModal
        summary={{
          score: 120,
          accuracy: 8,
          perfect: 1,
          good: 0,
          poor: 1,
          miss: 23,
          maxCombo: 1,
          averageMs: 0,
          tendency: "no tempo",
        }}
        mascotId="liz"
        showMascot
        onClose={() => {}}
        onReplay={() => {}}
      />,
    );
    expect(html).toContain("summary has-mascot");
    expect(html).toContain('data-mascot="liz"');
    expect(html).toContain('data-mascot-side="left"');
    expect(html).toContain('data-expression="frustrated"');
    expect(html).toContain("summary-chart-group is-perfect");
    expect(html).toContain("summary-chart-group is-good");
    expect(html).toContain("summary-chart-group is-poor");
    expect(html).toContain("summary-chart-group is-miss");
  });
});

describe("Top-bar staff visibility icon, bottom sheet layout, and WaitMode icon-first controls", () => {
  it("shows staff icon WITH X badge when sheet is visible and WITHOUT X badge when hidden", () => {
    const makeTopBar = (scoreOpen: boolean) =>
      renderToStaticMarkup(
        <PlayTopBar
          title="Groove"
          canEdit
          canForkCopy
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
          scoreOpen={scoreOpen}
          scoreLabel={scoreOpen ? "Ocultar partitura" : "Mostrar partitura"}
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

    const openHtml = makeTopBar(true);
    expect(openHtml).toContain('data-staff-visibility="hide"');
    expect(openHtml).toContain('data-staff-x-badge="1"');

    const closedHtml = makeTopBar(false);
    expect(closedHtml).toContain('data-staff-visibility="show"');
    expect(closedHtml).not.toContain('data-staff-x-badge="1"');
  });

  it("renders bottom-dock lean SheetView without side-only controls and shows pencil + bottom-dock controls on side sheet", () => {
    const sideHtml = renderToStaticMarkup(
      <SheetView
        score={null}
        form="compact"
        colored
        colors={DEFAULT_COLORS}
        enabledPieces={[]}
        looping={false}
        clock={{ currentBeat: () => 0, beatsPerBar: 4 }}
        selection={null}
        collapseLabel="Recolher partitura"
        onEditInStudio={() => {}}
        onDockBottom={() => {}}
        onForm={() => {}}
        onSelect={() => {}}
        onCollapse={() => {}}
      />,
    );
    expect(sideHtml).toContain('aria-label="Editar no Estúdio"');
    expect(sideHtml).toContain('aria-label="Mover partitura para baixo"');

    const bottomHtml = renderToStaticMarkup(
      <SheetView
        score={null}
        form="compact"
        colored
        colors={DEFAULT_COLORS}
        enabledPieces={[]}
        looping={false}
        clock={{ currentBeat: () => 0, beatsPerBar: 4 }}
        selection={null}
        collapseLabel="Recolher partitura"
        leanBottom
        onForm={() => {}}
        onSelect={() => {}}
        onCollapse={() => {}}
      />,
    );
    expect(bottomHtml).toContain("is-lean-bottom");
    expect(bottomHtml).toContain('data-strip-layout="horizontal"');
    expect(bottomHtml).toContain("sheet-strip-track");
    expect(bottomHtml).not.toContain("Partitura compacta");
    expect(bottomHtml).not.toContain("Treinar");

    const bottomPagedHtml = renderToStaticMarkup(
      <SheetView
        score={null}
        form="compact"
        colored
        colors={DEFAULT_COLORS}
        enabledPieces={[]}
        looping={false}
        clock={{ currentBeat: () => 0, beatsPerBar: 4 }}
        selection={null}
        collapseLabel="Recolher partitura"
        leanBottom
        bottomFlow="paged"
        onForm={() => {}}
        onSelect={() => {}}
        onCollapse={() => {}}
      />,
    );
    expect(bottomPagedHtml).toContain('data-bottom-flow="paged"');

    const budgetBottom = computeViewportLayoutBudget({
      width: 1280,
      height: 800,
      mode: "rockband",
      auxSheetWanted: true,
      sheetDock: "bottom",
      mascotEnabled: true,
    });
    expect(budgetBottom.visiblePane).toBe("both");
    expect(budgetBottom.splitColumns).toBe("1fr");
  });

  it("renders icon-only pencil button and original song audio toggle in WaitModeHeader", () => {
    const html = renderToStaticMarkup(
      <WaitModeHeader
        title="Groove"
        barRangeLabel="Comp. 1–2"
        status="briefing"
        bpm={100}
        metronome
        hasSongAudio
        songAudioEnabled={false}
        onToggleSongAudio={() => {}}
        difficulty="full"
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
        onEditInStudio={() => {}}
      />,
    );
    expect(html).toContain('aria-label="Ligar áudio original da música"');
    expect(html).toContain('aria-label="Editar no Estúdio"');
    expect(html).toContain('title="Editar no Estúdio"');
    expect(html).not.toContain(">Editar no Estúdio<");

    // Sound toggle stays clickable even when there is no original song audio (uses guide drum fallback)
    const chartOnlyHeader = renderToStaticMarkup(
      <WaitModeHeader
        title="Lição"
        barRangeLabel="Comp. 1–2"
        status="playing"
        bpm={90}
        metronome
        hasSongAudio={false}
        songAudioEnabled={false}
        onToggleSongAudio={() => {}}
        callResponse
        callResponsePause="2-beats"
        onCallResponsePause={() => {}}
        difficulty="full"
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
      />,
    );
    expect(chartOnlyHeader).toContain('aria-label="Ligar áudio guia da bateria"');
    expect(chartOnlyHeader).not.toContain("disabled");
    expect(chartOnlyHeader).toContain("Pausa entre turnos");
    expect(chartOnlyHeader).toContain("2 tempos");
  });
});
