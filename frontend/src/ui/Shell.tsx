import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { songIdentity } from "../charts/library";
import { useLocalCharts } from "../charts/useCharts";
import { downloadChart } from "../enchor/client";
import { sngFileName, type DrumChartHit } from "../enchor/map";
import { waitPassToSessionSummary } from "../engine/waitMode";
import type { KitProfileId } from "../input/kitProfile";
import { DEFAULT_JUDGE_DIFFICULTY, type JudgeDifficultyId } from "../judge/difficulty";
import { hitWindowPresetForExperienceMode } from "../judge/hitWindows";
import { COPY } from "../learn/copy";
import { progressProfile } from "../learn/profile";
import { STAR_RULES } from "../learn/stars";
import { LearnScreen } from "../learn/ui/LearnScreen";
import {
  enchorSongId,
  fileSongId,
  findSongInShelf,
  localChartSongId,
  presetSongId,
  type SavedSongEntry,
} from "../songs/shelf";
import { readShelfState } from "../songs/shelfStore";
import { useSongShelf, type SongPayloadInput } from "../songs/useSongShelf";
import type { Song } from "../song/types";
import { ThemeBackdrop } from "../theme/ThemeBackdrop";
import { scoreById } from "../score/catalog";
import {
  EXTRA_STAGE_AUDIO,
  EXTRA_STAGE_ID,
  EXTRA_STAGE_TITLE,
  FINAL_BOSS_AUDIO,
  FINAL_BOSS_ID,
  FINAL_BOSS_TITLE,
  extraStageSongForExperienceMode,
  finalBossSongForExperienceMode,
  isPerfectFinalBossClear,
} from "../score/finalBoss";
import { ThemeProvider } from "../theme/ThemeProvider";
import { getThemeById, type ExperienceMode, type ThemeId } from "../theme/themes";
import { resolveProfileExperienceMode, resolveProfileTheme } from "../profiles/profileSummary";
import type { VisualMode } from "../types/score";
import { filesToNamed } from "../import/ChartImport";
import { clearAppCache, downloadBackupFile, exportAppBackup, parseAppBackup } from "../prefs/backup";
import { useGlobalSettings } from "../prefs/globalSettings";
import { useProfiles } from "../profiles/useProfiles";
import { REGION_LABEL } from "../region/region";
import { activeFestivity } from "../seasonal/registry";
import { SeasonalLayer } from "../seasonal/SeasonalLayer";
import { pickCountCharacter, resolveCountCharacter } from "./countIn/cast";
import { ChartEditor } from "./ChartEditor";
import { GameScreen } from "./GameScreen";
import { chartPlaybackAudio, chartToSong, passageToChart, scoreToChart, songToChart } from "../studio/chartConvert";
import { officialSongById } from "../studio/catalog";
import { openForkSession, openPracticeForkSession, type EditorSession } from "../studio/session";
import type { WaitPassage } from "../engine/waitPassage";
import { StudioScreen } from "../studio/StudioScreen";
import type { ReturnToEditor } from "../studio/editorReturn";
import type { LibrarySong, SongChart, StudioProfile } from "../studio/types";
import { AppMenu } from "./AppMenu";
import { MappingDialog } from "./MappingDialog";
import { Modal } from "./Modal";
import { ProfilePicker } from "./ProfilePicker";
import { SettingsDialog } from "./SettingsDialog";
import { GlobalSettingsModal, type GlobalSettingsTabId } from "./settings/GlobalSettingsModal";
import { SummaryModal } from "./SummaryModal";
import { ToastMessage } from "./ToastMessage";
import { TrainingPage } from "./TrainingPage";
import { usePieceColors } from "./usePieceColors";
import { useStartScreenTheme } from "./useStartScreenTheme";
import { useToastNotice } from "./useToastNotice";
import { useTrainer } from "./useTrainer";
import { useUiPrefs } from "./useUiPrefs";

export function Shell() {
  const trainer = useTrainer();
  const ui = useUiPrefs();
  const profiles = useProfiles();
  const global = useGlobalSettings();
  const [picking, setPicking] = useState(true);
  const [globalModalTab, setGlobalModalTab] = useState<GlobalSettingsTabId | null>(null);
  const shellToast = useToastNotice(5500);
  const startTheme = useStartScreenTheme({
    active: picking || !profiles.active,
    enabled: global.settings.audio.startMusicEnabled,
    masterVolume: global.settings.audio.masterVolume,
    backingVolume: global.settings.audio.backingVolume,
    onEnabledChange: (next) => global.patchAudio({ startMusicEnabled: next }),
  });
  const [menu, setMenu] = useState(false);
  const [drills, setDrills] = useState(false);
  const [mapping, setMapping] = useState(false);
  const [settings, setSettings] = useState(false);
  const [help, setHelp] = useState(false);
  const [learning, setLearning] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [studioSession, setStudioSession] = useState<EditorSession | null>(null);
  const [returnToEditor, setReturnToEditor] = useState<ReturnToEditor | null>(null);
  const charts = useLocalCharts();
  const [activeSongHolder, setActiveSongHolder] = useState<{
    profileId: string | null;
    entry: Omit<SavedSongEntry, "openedAt" | "favoritedAt"> | null;
  }>({ profileId: null, entry: null });
  const activePayloadRef = useRef<SongPayloadInput | null>(null);
  const [shelfBusyId, setShelfBusyId] = useState<string | null>(null);
  const [menuError, setMenuError] = useState("");
  const [mapRev, setMapRev] = useState(0);
  const [colorProfile, setColorProfile] = useState<KitProfileId>("generic");
  const applied = useRef<{ id: string; engine: typeof trainer.engine } | null>(null);
  const player = profiles.active;
  const activeProfileId = player?.id ?? null;
  const activeSongEntry = activeSongHolder.profileId === activeProfileId ? activeSongHolder.entry : null;
  const shelf = useSongShelf(activeProfileId);
  const experienceMode: ExperienceMode = player ? resolveProfileExperienceMode(player) : "kids";
  const theme: ThemeId = player ? resolveProfileTheme(player) : "kids-sky";
  const themeDef = getThemeById(theme);
  const { colors, setColor, reset } = usePieceColors(colorProfile, themeDef.highway.voices);
  const isKidsMode = experienceMode === "kids";
  // Region detection only chose the festive calendar. It stays off with activeFestivity.
  const festivity = activeFestivity(player?.prefs.festivity ?? "auto", new Date(), "outro");
  const [infantilCount] = useState(pickCountCharacter);
  const character = isKidsMode ? infantilCount : resolveCountCharacter(player?.prefs.countCharacter ?? "auto", theme);
  const accessory = festivity === "natal" ? "hat" as const : null;
  const subtle = Boolean(player?.prefs.pro);
  const visualEffects = isKidsMode ? (player?.prefs.visualEffects ?? true) : true;
  const judgeDifficulty: JudgeDifficultyId = player?.prefs.judgeDifficulty ?? DEFAULT_JUDGE_DIFFICULTY;
  const playing = trainer.hud.playing;
  useEffect(() => {
    trainer.engine.setVisualEffects(visualEffects);
  }, [trainer.engine, visualEffects]);
  useEffect(() => {
    trainer.engine.setJudgeDifficulty(judgeDifficulty);
  }, [trainer.engine, judgeDifficulty]);
  useEffect(() => {
    trainer.engine.setHitWindowPreset(hitWindowPresetForExperienceMode(experienceMode));
  }, [trainer.engine, experienceMode]);
  useEffect(() => {
    trainer.engine.applyGlobalSettings(global.settings);
  }, [trainer.engine, global.settings, trainer.hud.midiDevices]);
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.playing = playing ? "1" : "0";
    if (festivity) root.dataset.festivity = festivity;
    else delete root.dataset.festivity;
  }, [playing, festivity]);
  const profile = useMemo(() => progressProfile(profiles.store), [profiles.store]);
  const summarySeq = trainer.hud.summarySeq;
  const dismissSummary = trainer.setDismissedSummary;

  useEffect(() => {
    if (learning) dismissSummary(summarySeq);
  }, [learning, summarySeq, dismissSummary]);

  function openLearn() {
    if (!player) {
      setMenu(false);
      setPicking(true);
      return;
    }
    trainer.engine.clock.pause();
    setMenu(false);
    setDrills(false);
    setStudioOpen(false);
    setLearning(true);
  }

  function openStudio(session: EditorSession | null = null) {
    if (!player) {
      setMenu(false);
      setPicking(true);
      return;
    }
    trainer.engine.clock.pause();
    setMenu(false);
    setDrills(false);
    setLearning(false);
    setStudioSession(session);
    setStudioOpen(true);
  }

  function currentStudioProfile(): StudioProfile | null {
    if (!player) return null;
    return {
      id: player.id,
      name: player.name,
      experienceMode,
      themeId: theme,
    };
  }

  function forkCurrentSong() {
    const profile = currentStudioProfile();
    if (!profile) return;
    let source: LibrarySong | null = null;
    if (trainer.chart) {
      const chart = songToChart(trainer.chart);
      source = {
        id: `chart:${trainer.chart.title}`,
        official: true,
        ownerProfileId: null,
        visibility: "public",
        title: trainer.chart.title,
        artist: trainer.chart.artist ?? "",
        bpm: chart.bpm,
        barCount: Math.max(1, chart.notes.reduce((max, note) => Math.max(max, note.bar), 0) + 1),
        ownerName: "oficial",
        chart,
      };
    } else if (trainer.presetId) {
      source = officialSongById(`preset:${trainer.presetId}`, experienceMode) ?? null;
      if (!source) {
        const score = scoreById(trainer.presetId);
        if (score) {
          const chart = scoreToChart(score);
          source = {
            id: `preset:${trainer.presetId}`,
            official: true,
            ownerProfileId: null,
            visibility: "public",
            title: score.title,
            artist: "",
            bpm: chart.bpm,
            barCount: Math.max(1, chart.notes.reduce((max, note) => Math.max(max, note.bar), 0) + 1),
            ownerName: "oficial",
            chart,
          };
        }
      }
    }
    if (!source) return;
    openStudio(openForkSession(source, profile));
  }

  function editPracticeInStudio(passage: WaitPassage) {
    openStudio(openPracticeForkSession(passageToChart(passage), passage.title));
  }

  async function playStudioChart(chart: SongChart, loop: boolean, _song: LibrarySong | null = null, editorReturn?: ReturnToEditor) {
    const song = chartToSong(chart);
    const audio = chartPlaybackAudio(chart);
    setStudioOpen(false);
    setStudioSession(editorReturn?.session ?? null);
    setReturnToEditor(editorReturn ?? null);
    setDrills(false);
    setLearning(false);
    await trainer.openImported(song, audio);
    if (loop) {
      const last = chart.notes.reduce((max, note) => Math.max(max, note.timeSec), 0);
      const barSec = (60 / chart.bpm) * (chart.timeSignature[0] || 4);
      trainer.applyLoop({ aSec: 0, bSec: Math.max(0.5, last + barSec), enabled: true });
    }
  }

  function resumeEditorFromGame() {
    if (!returnToEditor) return;
    trainer.engine.clock.pause();
    setStudioSession(returnToEditor.session);
    setStudioOpen(true);
    setReturnToEditor(null);
  }

  async function openLocalSong(song: Song, chartId?: string, opts?: { record?: boolean }) {
    setMenu(false);
    setMenuError("");
    const id = localChartSongId(chartId ?? songIdentity(song.artist ?? "", song.title));
    const savedPrefs = shelf.entryById(id)?.prefs;
    await trainer.openImported(song, { drums: null, backing: null }, savedPrefs);
    const entry: Omit<SavedSongEntry, "openedAt" | "favoritedAt"> = {
      id,
      kind: "local",
      title: song.title || "Sem título",
      artist: song.artist ?? "",
      localChartId: chartId,
    };
    const payload: SongPayloadInput = { kind: "local", song };
    setActiveSongHolder({ profileId: activeProfileId, entry });
    activePayloadRef.current = payload;
    if (opts?.record !== false) shelf.recordOpen(entry, payload);
  }

  function openPresetSong(id: string, opts?: { record?: boolean }) {
    if (!scoreById(id)) return;
    const songId = presetSongId(id);
    const savedPrefs = shelf.entryById(songId)?.prefs;
    trainer.selectPreset(id, savedPrefs);
    const entry: Omit<SavedSongEntry, "openedAt" | "favoritedAt"> = {
      id: songId,
      kind: "preset",
      title: scoreById(id)?.title ?? "Treino livre",
      artist: "",
      presetId: id,
    };
    setActiveSongHolder({ profileId: activeProfileId, entry });
    activePayloadRef.current = null;
    if (opts?.record !== false) shelf.recordOpen(entry);
  }

  const save = useCallback(
    (patch: Parameters<typeof profiles.save>[1]) => {
      if (!player) return;
      profiles.save(player.id, patch);
    },
    [player, profiles],
  );

  async function openNamed(
    named: Awaited<ReturnType<typeof filesToNamed>>,
    hit?: DrumChartHit,
    opts?: { record?: boolean; existingEntry?: Omit<SavedSongEntry, "openedAt" | "favoritedAt"> },
  ) {
    trainer.importer.load(named);
    const song = trainer.importer.songForDisk();
    if (!song) {
      setMenuError(trainer.importer.error || "Não consegui abrir esse arquivo.");
      return;
    }
    setMenuError("");
    setMenu(false);
    setDrills(false);

    const firstFile = named[0];
    const totalBytes = named.reduce((sum, item) => sum + item.data.byteLength, 0);
    const entry: Omit<SavedSongEntry, "openedAt" | "favoritedAt"> =
      opts?.existingEntry ??
      (hit
        ? {
            id: enchorSongId(hit.md5),
            kind: "enchor",
            title: hit.title || song.title || "Sem título",
            artist: hit.artist || song.artist || "",
            charter: hit.charter,
            durationLabel: hit.durationLabel,
            albumArtUrl: hit.albumArtUrl,
            enchorHit: hit,
            fileName: firstFile?.name,
          }
        : {
            id: fileSongId(firstFile?.name || song.title || "chart", totalBytes),
            kind: "file",
            title: song.title || firstFile?.name || "Sem título",
            artist: song.artist ?? "",
            fileName: firstFile?.name,
          });
    const savedPrefs = opts?.existingEntry?.prefs ?? shelf.entryById(entry.id)?.prefs;
    await trainer.openImported(song, trainer.importer.playback(), savedPrefs);

    const payload: SongPayloadInput = { kind: "package", files: named };
    setActiveSongHolder({ profileId: activeProfileId, entry });
    activePayloadRef.current = payload;
    if (opts?.record !== false) shelf.recordOpen(entry, payload);
  }

  async function openFile(file: File) {
    await openNamed(await filesToNamed([file]));
  }

  const openSavedSongRef = useRef<(entry: SavedSongEntry, opts?: { silent?: boolean }) => Promise<void>>(async () => {});
  useLayoutEffect(() => {
    openSavedSongRef.current = async (entry: SavedSongEntry, opts?: { silent?: boolean }) => {
      const record = !opts?.silent;
      if (entry.kind === "preset" && entry.presetId && scoreById(entry.presetId)) {
        if (!opts?.silent) {
          setMenu(false);
          setDrills(false);
          setMenuError("");
        }
        openPresetSong(entry.presetId, { record });
        if (record) save({ lastPresetId: entry.presetId });
        return;
      }

      setShelfBusyId(entry.id);
      if (!opts?.silent) setMenuError("");
      try {
        const stored = await shelf.readPayload(entry.id);
        if (stored?.kind === "local") {
          await openLocalSong(stored.song, entry.localChartId, { record });
          return;
        }
        if (stored?.kind === "package" && stored.files.length > 0) {
          await openNamed(stored.files, entry.enchorHit, { record, existingEntry: entry });
          return;
        }
        if (entry.kind === "local" && entry.localChartId) {
          const match = charts.charts.find((c) => c.id === entry.localChartId);
          if (match) {
            await openLocalSong(match.song, match.id, { record });
            return;
          }
        }
        if (entry.kind === "enchor" && entry.enchorHit) {
          const data = await downloadChart(entry.enchorHit, () => {});
          await openNamed([{ name: entry.fileName || sngFileName(entry.enchorHit), data }], entry.enchorHit, {
            record,
            existingEntry: entry,
          });
          return;
        }
        if (!opts?.silent) {
          setMenuError("Esse arquivo não está mais no cache do navegador. Abra o arquivo novamente.");
        }
      } catch (err) {
        if (!opts?.silent) {
          setMenuError(err instanceof Error ? err.message : "Não consegui abrir essa música.");
        }
      } finally {
        setShelfBusyId(null);
      }
    };
  });

  useEffect(() => {
    if (!player || (applied.current?.id === player.id && applied.current.engine === trainer.engine)) return;
    const switching = applied.current != null && applied.current.id !== player.id;
    applied.current = { id: player.id, engine: trainer.engine };
    if (switching) {
      trainer.engine.haltSession();
      setLearning(false);
      setMenu(false);
      setDrills(false);
    }
    const prefs = player.prefs;
    trainer.engine.setCountInStyle(prefs.countIn);
    trainer.setMetronome(prefs.metronome);
    trainer.engine.clock.setMetronome(prefs.metronome);
    trainer.applyGuide(prefs.guide);
    trainer.setZoom(prefs.zoom);
    trainer.engine.setZoom(prefs.zoom);
    trainer.setMode(prefs.visualMode);
    trainer.engine.setMode(prefs.visualMode);

    // Restore this profile's own last song (or fall back to its preset when switching profiles)
    const profileShelf = readShelfState(player.id);
    const lastEntry = findSongInShelf(profileShelf, profileShelf.lastSongId);
    if (lastEntry) {
      void openSavedSongRef.current(lastEntry, { silent: true });
    } else {
      activePayloadRef.current = null;
      const fallbackPreset = prefs.lastPresetId && scoreById(prefs.lastPresetId) ? prefs.lastPresetId : "groove_verso";
      trainer.selectPreset(fallbackPreset);
    }
  }, [player, trainer]);

  const currentSongEntry = useMemo<Omit<SavedSongEntry, "openedAt" | "favoritedAt">>(() => {
    if (activeSongEntry) return activeSongEntry;
    const preset = scoreById(trainer.presetId);
    return {
      id: presetSongId(trainer.presetId),
      kind: "preset",
      title: preset?.title ?? "Treino livre",
      artist: "",
      presetId: trainer.presetId,
    };
  }, [activeSongEntry, trainer.presetId]);

  const handleExportBackup = useCallback(() => {
    const json = exportAppBackup({
      profilesState: profiles.store.exportState(),
      globalSettings: global.settings,
    });
    downloadBackupFile(json);
  }, [global.settings, profiles.store]);

  const handleImportBackup = useCallback(
    (rawJson: string): { ok: boolean; message: string } => {
      const parsed = parseAppBackup(rawJson);
      if (!parsed.ok) return { ok: false, message: parsed.error };
      global.replace(parsed.data.globalSettings);
      profiles.store.replaceState(parsed.data.profiles);
      profiles.refresh();
      return {
        ok: true,
        message: `Backup restaurado com sucesso (${parsed.summary.profileCount} ${parsed.summary.profileCount === 1 ? "perfil" : "perfis"}).`,
      };
    },
    [global, profiles],
  );

  const handleSelectMidiDevice = useCallback(
    (id: string) => {
      trainer.engine.input.selectDevice(id);
      global.patchMidi({ selectedDeviceId: id });
    },
    [global, trainer.engine.input],
  );

  const handleRefreshMidiDevices = useCallback(() => {
    void trainer.engine.refreshMidiDevices();
  }, [trainer.engine]);

  const handleTestMetronome = useCallback(() => {
    void trainer.engine.playMetronomeTest(100);
  }, [trainer.engine]);

  const handleTestSound = useCallback(async () => {
    return trainer.engine.playSoundTest();
  }, [trainer.engine]);

  const openFinalBoss = useCallback(async () => {
    startTheme.fadeOut();
    setMenu(false);
    setDrills(false);
    setLearning(false);
    setMenuError("");
    const bossSong = finalBossSongForExperienceMode(experienceMode);
    const id = localChartSongId(FINAL_BOSS_ID);
    const savedPrefs = shelf.entryById(id)?.prefs;
    await trainer.openImported(bossSong, FINAL_BOSS_AUDIO, savedPrefs);
    const entry: Omit<SavedSongEntry, "openedAt" | "favoritedAt"> = {
      id,
      kind: "local",
      title: FINAL_BOSS_TITLE,
      artist: "Final Boss",
    };
    const payload: SongPayloadInput = { kind: "local", song: bossSong };
    setActiveSongHolder({ profileId: activeProfileId, entry });
    activePayloadRef.current = payload;
  }, [activeProfileId, experienceMode, shelf, startTheme, trainer]);

  const openExtraStage = useCallback(async () => {
    if (!player?.extraStageUnlocked) return;
    startTheme.fadeOut();
    setMenu(false);
    setDrills(false);
    setLearning(false);
    setMenuError("");
    const extraSong = extraStageSongForExperienceMode(experienceMode);
    const id = localChartSongId(EXTRA_STAGE_ID);
    const savedPrefs = shelf.entryById(id)?.prefs;
    await trainer.openImported(extraSong, EXTRA_STAGE_AUDIO, savedPrefs);
    const entry: Omit<SavedSongEntry, "openedAt" | "favoritedAt"> = {
      id,
      kind: "local",
      title: EXTRA_STAGE_TITLE,
      artist: "Extra Stage",
    };
    const payload: SongPayloadInput = { kind: "local", song: extraSong };
    setActiveSongHolder({ profileId: activeProfileId, entry });
    activePayloadRef.current = payload;
  }, [activeProfileId, experienceMode, player?.extraStageUnlocked, shelf, startTheme, trainer]);

  // Unlock secret Extra Stage when active profile clears Final Boss with 100% Perfect
  const lastCheckedSummarySeqRef = useRef(0);
  useEffect(() => {
    const summary = trainer.hud.summary;
    const seq = trainer.hud.summarySeq;
    if (!player || !summary || seq === 0 || seq === lastCheckedSummarySeqRef.current) return;
    lastCheckedSummarySeqRef.current = seq;
    if (currentSongEntry.id !== localChartSongId(FINAL_BOSS_ID)) return;
    const expectedNotes = trainer.engine.loop.score?.notes.length;
    if (!isPerfectFinalBossClear(summary, expectedNotes)) return;
    const unlockedNow = profiles.store.unlockExtraStage(player.id);
    if (unlockedNow) {
      profiles.refresh();
      shellToast.show(`⚡ 100% PERFEITO! EXTRA STAGE secreto desbloqueado: ${EXTRA_STAGE_TITLE}!`);
    }
  }, [
    currentSongEntry.id,
    player,
    profiles,
    shellToast,
    trainer.engine.loop.score?.notes.length,
    trainer.hud.summary,
    trainer.hud.summarySeq,
  ]);

  const currentSongIsFavorite = shelf.isFavorite(currentSongEntry.id);
  const handleToggleCurrentFavorite = useCallback(() => {
    shelf.toggleFavorite(currentSongEntry, activePayloadRef.current ?? undefined);
  }, [currentSongEntry, shelf]);

  useEffect(() => {
    trainer.setSongPrefsListener((patch) => {
      shelf.patchSongPrefs(currentSongEntry, patch);
    });
    return () => trainer.setSongPrefsListener(null);
  }, [currentSongEntry, shelf, trainer]);

  return (
    <ThemeProvider theme={theme} experienceMode={experienceMode}>
      <ThemeBackdrop theme={themeDef} variant="gameplay" quiet={playing} fixed />
      <SeasonalLayer id={festivity} subtle={subtle || playing} still={playing} />
      <div
        id="app"
        data-pro={player?.prefs.pro ? "on" : "off"}
        data-note-style={ui.noteStyle}
        data-theme={theme}
        data-theme-category={themeDef.category}
        data-color-scheme={themeDef.colorScheme}
        data-button-style={themeDef.shape.buttonStyle}
        data-experience-mode={experienceMode}
        data-playing={playing ? "1" : "0"}
        data-festivity={festivity ?? "off"}
      >
        <GameScreen
          trainer={trainer}
          pro={player?.prefs.pro ?? false}
          laneLayout={player?.prefs.laneLayout ?? "song"}
          noteStyle={ui.noteStyle}
          onNoteStyle={ui.setNoteStyle}
          sheetForm={ui.sheetForm}
          colors={colors}
          covered={drills || learning || studioOpen}
          canForkCopy={Boolean(player)}
          onForkCopy={() => forkCurrentSong()}
          onEditInStudio={(passage) => editPracticeInStudio(passage)}
          onReturnToEditor={returnToEditor ? resumeEditorFromGame : undefined}
          countAnimation={player?.prefs.countInAnimation ?? true}
          character={character}
          accessory={accessory}
          experienceMode={experienceMode}
          theme={theme}
          mascotChoice={player?.mascotId ?? "random"}
          useUniversalStickingNotation={player?.prefs.useUniversalStickingNotation ?? true}
          leftHanded={player?.prefs.leftHanded ?? false}
          autoStickingDefault={player?.prefs.autoStickingDefault ?? false}
          locale={global.settings.system.locale}
          judgeDifficulty={judgeDifficulty}
          onJudgeDifficulty={(next) => save({ judgeDifficulty: next })}
          onMenu={() => { setMenuError(""); setMenu(true); }}
          onProfile={setColorProfile}
          onSheetForm={ui.setSheetForm}
          onMetronome={(on) => {
            trainer.setMetronome(on);
            trainer.engine.clock.setMetronome(on);
            save({ metronome: on });
          }}
          onGuide={(on) => {
            trainer.applyGuide(on, true);
            save({ guide: on });
          }}
          onMode={(mode: VisualMode) => save({ visualMode: mode })}
          isFavorite={currentSongIsFavorite}
          onToggleFavorite={handleToggleCurrentFavorite}
        />
        {menu ? (
          <AppMenu
            busy={trainer.importer.busy}
            experienceMode={experienceMode}
            theme={theme}
            error={menuError}
            onClose={() => setMenu(false)}
            onFile={(file) => void openFile(file)}
            onPackage={(file, hit) => void openNamed([file], hit)}
            onDrills={() => { setMenu(false); setDrills(true); }}
            onMapping={() => { setMenu(false); setMapping(true); }}
            onSettings={() => { setMenu(false); setSettings(true); }}
            onHelp={() => { setMenu(false); setHelp(true); }}
            onTheme={(next) => {
              if (!player) return;
              const res = profiles.store.patchAppearance(player.id, { themeId: next, theme: next });
              if (res.ok) profiles.refresh();
            }}
            onProfiles={() => { setMenu(false); setLearning(false); setPicking(true); }}
            onLearn={() => openLearn()}
            onStudio={() => openStudio()}
            learnLabel={COPY.trail.entry}
            localCharts={charts.charts}
            onOpenLocal={(song, chartId) => void openLocalSong(song, chartId)}
            onRenameLocal={charts.rename}
            onRemoveLocal={charts.remove}
            historySongs={shelf.history}
            favoriteSongs={shelf.favorites}
            shelfBusyId={shelfBusyId}
            isSongFavorite={shelf.isFavorite}
            onOpenSavedSong={(entry) => void openSavedSongRef.current(entry)}
            onToggleSavedFavorite={(entry) => shelf.toggleFavorite(entry)}
          />
        ) : null}
        {studioOpen && player ? (
          <StudioScreen
            key={studioSession ? `${studioSession.kind}:${studioSession.sourceSongId ?? studioSession.recordId ?? "new"}` : "library"}
            profile={{
              id: player.id,
              name: player.name,
              experienceMode,
              themeId: theme,
            }}
            experienceMode={experienceMode}
            extraStageUnlocked={Boolean(player.extraStageUnlocked)}
            initialSession={studioSession}
            engine={trainer.engine}
            colors={colors}
            colored={trainer.coloredNotes}
            onColored={trainer.setColoredNotes}
            onClose={() => {
              setStudioOpen(false);
              setStudioSession(null);
              setReturnToEditor(null);
            }}
            onPlayChart={(chart, loop, song, editorReturn) => void playStudioChart(chart, loop, song, editorReturn)}
          />
        ) : null}
        {drills ? (
          <TrainingPage
            theme={theme}
            experienceMode={experienceMode}
            engine={trainer.engine}
            colors={colors}
            colored={trainer.coloredNotes}
            initialEnabledPieces={trainer.activePieces}
            initialMetronome={trainer.metronome}
            noteStyle={ui.noteStyle}
            onNoteStyle={ui.setNoteStyle}
            useUniversalStickingNotation={player?.prefs.useUniversalStickingNotation ?? true}
            leftHanded={player?.prefs.leftHanded ?? false}
            mascotChoice={player?.mascotId ?? "random"}
            songsProgress={player?.songs}
            lessonsProgress={player?.lessons}
            onDrillPassComplete={(drill, report) => {
              const saved = profiles.store.recordSong(
                presetSongId(drill.id),
                "full",
                {
                  bpmMin: Math.max(40, drill.bpm - 20),
                  bpmTarget: drill.bpm,
                  goal: { minStars: 2, minAccuracy: STAR_RULES[2], passesAtTarget: 1 },
                },
                waitPassToSessionSummary(report),
                report.bpm,
              );
              if (!saved.ok) return null;
              profiles.refresh();
              return {
                stars: saved.review.stars,
                accuracy: saved.review.accuracy,
                platinum: saved.review.platinum,
              };
            }}
            onFinalBoss={() => void openFinalBoss()}
            extraStageUnlocked={Boolean(player?.extraStageUnlocked)}
            onExtraStage={() => void openExtraStage()}
            onBack={() => setDrills(false)}
            onEditInStudio={(passage) => editPracticeInStudio(passage)}
          />
        ) : null}
        {mapping ? (
          <MappingDialog
            devices={trainer.hud.midiDevices}
            selectedId={trainer.hud.midiSelectedId}
            learnPiece={trainer.hud.learnPiece}
            book={trainer.engine.input.bindings.book}
            colors={colors}
            onSelect={handleSelectMidiDevice}
            onArm={(piece) => trainer.engine.input.armLearn(piece)}
            onRemove={(piece, index) => {
              trainer.engine.input.bindings.remove(piece, index);
              setMapRev((value) => value + 1);
            }}
            onColor={setColor}
            onResetColors={reset}
            onResetMap={() => {
              trainer.engine.input.resetPadMap();
              setMapRev((value) => value + 1);
            }}
            onClose={() => setMapping(false)}
          />
        ) : null}
        {settings && player ? (
          <SettingsDialog
            profileName={player.name}
            mascotId={player.mascotId}
            experienceMode={experienceMode}
            theme={theme}
            startMode={trainer.startMode}
            zoom={player.prefs.zoom}
            laneLayout={player.prefs.laneLayout}
            colored={trainer.coloredNotes}
            pro={player.prefs.pro}
            countIn={player.prefs.countIn}
            countInAnimation={player.prefs.countInAnimation}
            countCharacter={player.prefs.countCharacter}
            regionChoice={player.prefs.region}
            regionLabel={player.prefs.region === "auto" ? "Automático" : REGION_LABEL[player.prefs.region]}
            regionAutomatic={false}
            festivity={player.prefs.festivity}
            visualEffects={player.prefs.visualEffects}
            judgeDifficulty={judgeDifficulty}
            useUniversalStickingNotation={player.prefs.useUniversalStickingNotation}
            leftHanded={player.prefs.leftHanded}
            autoStickingDefault={player.prefs.autoStickingDefault}
            showGrooveCard={player.prefs.showGrooveCard}
            bindingBook={trainer.engine.input.bindings.book}
            globalSettings={global.settings}
            midiDevices={trainer.hud.midiDevices}
            midiSelectedId={trainer.hud.midiSelectedId}
            midiStatus={trainer.hud.midiStatus}
            midiMonitor={trainer.hud.midiMonitor}
            lastMidiEvent={trainer.hud.lastMidiEvent}
            profileCount={profiles.players.length}
            onProfileName={(name) => {
              const res = profiles.store.patchAppearance(player.id, { name });
              if (res.ok) profiles.refresh();
            }}
            onMascot={(mascotId) => {
              const res = profiles.store.patchAppearance(player.id, { mascotId });
              if (res.ok) profiles.refresh();
            }}
            onExperienceMode={(next) => {
              const res = profiles.store.patchAppearance(player.id, {
                experienceMode: next,
                kind: next === "kids" ? "kid" : "adult",
              });
              if (res.ok) profiles.refresh();
            }}
            onTheme={(next) => {
              const res = profiles.store.patchAppearance(player.id, {
                themeId: next,
                theme: next,
              });
              if (res.ok) profiles.refresh();
            }}
            onStartMode={(mode) => {
              trainer.setStartMode(mode);
              trainer.engine.setStartMode(mode);
            }}
            onZoom={(value) => {
              trainer.setZoom(value);
              trainer.engine.setZoom(value);
              save({ zoom: value });
            }}
            onLaneLayout={(mode) => save({ laneLayout: mode })}
            onColored={(on) => {
              trainer.setColoredNotes(on);
              trainer.engine.setColoredNotes(on);
            }}
            onPro={(on) => save({ pro: on })}
            onCountIn={(style) => {
              trainer.engine.setCountInStyle(style);
              save({ countIn: style });
            }}
            onCountInAnimation={(on) => save({ countInAnimation: on })}
            onCountCharacter={(choice) => save({ countCharacter: choice })}
            onRegion={(choice) => save({ region: choice })}
            onFestivity={(choice) => save({ festivity: choice })}
            onVisualEffects={(on) => save({ visualEffects: on })}
            onJudgeDifficulty={(next) => save({ judgeDifficulty: next })}
            onUniversalStickingNotation={(on) => save({ useUniversalStickingNotation: on })}
            onLeftHanded={(on) => save({ leftHanded: on })}
            onAutoStickingDefault={(on) => save({ autoStickingDefault: on })}
            onShowGrooveCard={(on) => save({ showGrooveCard: on })}
            onSelectMidiDevice={handleSelectMidiDevice}
            onRefreshMidiDevices={handleRefreshMidiDevices}
            onPatchGlobalMidi={global.patchMidi}
            onPatchGlobalAudio={global.patchAudio}
            onPatchGlobalSystem={global.patchSystem}
            onTestMetronome={handleTestMetronome}
            onTestSound={() => void handleTestSound()}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onClearCache={clearAppCache}
            onClose={() => setSettings(false)}
          />
        ) : null}
        {learning && player ? (
          <LearnScreen
            progress={profiles.store}
            profile={profile}
            engine={trainer.engine}
            colors={colors}
            colored={trainer.coloredNotes}
            initialEnabledPieces={trainer.activePieces}
            initialMetronome={trainer.metronome}
            noteStyle={ui.noteStyle}
            onNoteStyle={ui.setNoteStyle}
            useUniversalStickingNotation={player.prefs.useUniversalStickingNotation}
            leftHanded={player.prefs.leftHanded}
            mascotChoice={player.mascotId}
            experienceMode={experienceMode}
            theme={theme}
            onTheme={(next) => save({ theme: next })}
            onFinalBoss={() => void openFinalBoss()}
            extraStageUnlocked={Boolean(player?.extraStageUnlocked)}
            onExtraStage={() => void openExtraStage()}
            accessory={accessory}
            onEditInStudio={(passage) => editPracticeInStudio(passage)}
            onClose={() => {
              setLearning(false);
              profiles.refresh();
            }}
          />
        ) : null}
        {help ? (
          <Modal title="Como tocar" onClose={() => setHelp(false)}>
            <p>Toque em Tocar. O personagem conta e a música começa. Bata no pad quando a nota chegar na linha. O loop repete o trecho. A velocidade deixa mais devagar sem mudar o som.</p>
          </Modal>
        ) : null}
        {!learning && trainer.openSummary ? (
          <Modal title="Resumo da música" onClose={() => trainer.setDismissedSummary(trainer.hud.summarySeq)}>
            <SummaryModal
              summary={trainer.openSummary}
              onClose={() => trainer.setDismissedSummary(trainer.hud.summarySeq)}
              onReplay={() => {
                trainer.setDismissedSummary(trainer.hud.summarySeq);
                void trainer.engine.replay();
              }}
            />
          </Modal>
        ) : null}
        {trainer.editorOpen ? (
          <ChartEditor
            source={trainer.chart}
            backingUrl={trainer.playback?.backing ?? null}
            canKeepAudio={trainer.stemsReady}
            colors={colors}
            onClose={() => trainer.setEditorOpen(false)}
            onSave={(song, keepAudio) => {
              const source = trainer.chart;
              charts.save({
                identity: songIdentity(source?.artist || song.artist, source?.title || song.title),
                title: song.title,
                artist: song.artist,
                label: song.title,
                song,
              });
              setDrills(false);
              void trainer.testEdited(song, keepAudio);
            }}
            onTest={(song, keepAudio) => {
              setDrills(false);
              void trainer.testEdited(song, keepAudio);
            }}
          />
        ) : null}
        {picking || !player ? (
          <ProfilePicker
            players={profiles.players}
            activeId={player?.id ?? null}
            store={profiles.store}
            midiDevices={trainer.hud.midiDevices}
            midiSelectedId={trainer.hud.midiSelectedId}
            midiStatus={trainer.hud.midiStatus}
            themePlaying={startTheme.isPlaying}
            themeMutedByVolume={startTheme.mutedByVolume}
            onToggleThemeMusic={startTheme.toggle}
            onReadThemeFrequency={startTheme.readFrequencyData}
            onOpenGlobalSettings={(tab = "midi") => setGlobalModalTab(tab)}
            onChange={profiles.refresh}
            onDone={() => {
              startTheme.fadeOut();
              setPicking(false);
            }}
          />
        ) : null}
        {globalModalTab ? (
          <GlobalSettingsModal
            initialTab={globalModalTab}
            settings={global.settings}
            devices={trainer.hud.midiDevices}
            selectedDeviceId={trainer.hud.midiSelectedId}
            midiStatus={trainer.hud.midiStatus}
            midiMonitor={trainer.hud.midiMonitor}
            lastMidiEvent={trainer.hud.lastMidiEvent}
            profileCount={profiles.players.length}
            onSelectDevice={handleSelectMidiDevice}
            onRefreshDevices={handleRefreshMidiDevices}
            onOpenPadMapping={() => setMapping(true)}
            onPatchMidi={global.patchMidi}
            onPatchAudio={global.patchAudio}
            onPatchSystem={global.patchSystem}
            onTestMetronome={handleTestMetronome}
            onTestSound={() => void handleTestSound()}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onClearCache={clearAppCache}
            onClose={() => setGlobalModalTab(null)}
          />
        ) : null}
      </div>
      <ToastMessage message={shellToast.message} theme={theme} onDismiss={shellToast.dismiss} />
      <span hidden data-map-rev={mapRev} />
    </ThemeProvider>
  );
}
