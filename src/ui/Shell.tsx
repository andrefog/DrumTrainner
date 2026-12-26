import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  AUDIO_OUTPUT_PROFILE_META,
  readSessionSyncByProfile,
  resolveEffectiveLatencyMs,
  writeSessionSyncByProfile,
  type AudioOutputProfileId,
  type SessionSyncByProfile,
  type SessionSyncVerdict,
} from "../audio/outputLatency";
import { armEarlySamplePreload } from "../audio/Synth";
import { songIdentity } from "../charts/library";
import { useLocalCharts } from "../charts/useCharts";
import { hitTrace, type TraceMode } from "../debug/hitTrace";
import { downloadChart } from "../enchor/client";
import { sngFileName, type DrumChartHit } from "../enchor/map";
import { waitPassToSessionSummary } from "../engine/waitMode";
import type { KitProfileId } from "../input/kitProfile";
import {
  bestRunKey,
  isFullSongRunEligible,
  type BestRunComparison,
} from "../judge/bestRun";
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
import { getThemeById, resolveCustomSheetPaper, type ExperienceMode, type ThemeId } from "../theme/themes";
import { resolveProfileExperienceMode, resolveProfileTheme } from "../profiles/profileSummary";
import type { PieceId, VisualMode } from "../types/score";
import type { PlayMascotId } from "./mascot/mood";
import { filesToNamed } from "../import/ChartImport";
import { clearAppCache, downloadBackupFile, exportAppBackup, parseAppBackup } from "../prefs/backup";
import { useGlobalSettings } from "../prefs/globalSettings";
import { useProfiles } from "../profiles/useProfiles";
import { REGION_LABEL } from "../region/region";
import { activeFestivity } from "../seasonal/registry";
import { SeasonalLayer } from "../seasonal/SeasonalLayer";
import { GameScreen, type EditInStudioRequest, type EditInStudioResult } from "./GameScreen";
import { chartPlaybackAudio, chartToSong, passageToChart } from "../studio/chartConvert";
import {
  openExcerptForkSession,
  openFullSongEditorSession,
  openPracticeForkSession,
  type EditorSession,
} from "../studio/session";
import { resolveActiveStudioSource } from "../studio/sliceChart";
import type { WaitPassage } from "../engine/waitPassage";
import { StudioScreen } from "../studio/StudioScreen";
import type { ReturnToEditor } from "../studio/editorReturn";
import type { LibrarySong, SongChart, StudioProfile } from "../studio/types";
import {
  DEFAULT_DRILLS_CONTEXT,
  createInitialNavigationStack,
  currentNavigationEntry,
  hasNavigationKind,
  popNavigation,
  pushNavigation,
  resetNavigationToGame,
  updateTopNavigation,
  type NavigationStack,
} from "./navigationStack";
import { AppMenu } from "./AppMenu";
import { AudioSessionProvider, type AudioSessionContextValue } from "./AudioSessionContext";
import { HitTraceFloatingPill } from "./HitTraceControls";
import { MappingDialog } from "./MappingDialog";
import { Modal } from "./Modal";
import { ProfilePicker } from "./ProfilePicker";
import { SessionSyncOverlay } from "./SessionSyncOverlay";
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
  const [sessionSync, setSessionSync] = useState<SessionSyncByProfile>(() => readSessionSyncByProfile());
  const [syncOverlay, setSyncOverlay] = useState<{
    bpm: number;
    resumePlay: (() => void) | null;
  } | null>(null);
  const [syncActionBanner, setSyncActionBanner] = useState<{
    profile: AudioOutputProfileId;
    measuredMs: number;
    previousMs: number;
    savedProfileMs: number;
  } | null>(null);
  const activeOutputProfile = global.settings.audio.outputProfile;
  const effectiveOutputLatencyMs = resolveEffectiveLatencyMs(
    activeOutputProfile,
    global.settings.audio.latencyMs,
    sessionSync,
  );
  const shellToast = useToastNotice(5500);
  const startTheme = useStartScreenTheme({
    active: picking || !profiles.active,
    enabled: global.settings.audio.startMusicEnabled,
    masterVolume: global.settings.audio.masterMuted ? 0 : global.settings.audio.masterVolume,
    backingVolume: global.settings.audio.backingVolume,
    onEnabledChange: (next) => global.patchAudio({ startMusicEnabled: next }),
  });
  const [menu, setMenu] = useState(false);
  const [navStack, setNavStack] = useState<NavigationStack>(createInitialNavigationStack);
  const [mapping, setMapping] = useState(false);
  const [settings, setSettings] = useState(false);
  const [help, setHelp] = useState(false);
  const studioSessionNonceRef = useRef(0);
  const [returnToEditor, setReturnToEditor] = useState<{
    editorReturn: ReturnToEditor;
    stack: NavigationStack;
  } | null>(null);
  const activeStudioSongRef = useRef<LibrarySong | null>(null);
  const topRoute = currentNavigationEntry(navStack);
  const isLearningActive = topRoute.kind === "learn" || topRoute.kind === "learn-wait";
  const drillsNavEntry = useMemo(
    () => [...navStack].reverse().find((entry) => entry.kind === "drills"),
    [navStack],
  );
  const learnNavEntry = useMemo(
    () => [...navStack].reverse().find((entry) => entry.kind === "learn"),
    [navStack],
  );
  const popNav = useCallback(() => {
    setNavStack((current) => popNavigation(current));
  }, []);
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
  const accessory = festivity === "natal" ? "hat" as const : null;
  const subtle = Boolean(player?.prefs.pro);
  const showSideMascot = player?.prefs.showSideMascot ?? isKidsMode;
  const noteParticles = player?.prefs.noteParticles ?? player?.prefs.visualEffects ?? isKidsMode;
  const themeAnimations = player?.prefs.themeAnimations ?? player?.prefs.visualEffects ?? isKidsMode;
  const streakGlow = player?.prefs.streakGlow ?? isKidsMode;
  const sheetBgColor = player?.prefs.sheetBgColor ?? null;
  const customSheetPaper = useMemo(() => resolveCustomSheetPaper(sheetBgColor), [sheetBgColor]);
  const mainSelectionRef = useRef<{ start: number; end: number } | null>(null);
  const [activeSessionMascot, setActiveSessionMascot] = useState<PlayMascotId>("liz");
  const judgeDifficulty: JudgeDifficultyId = player?.prefs.judgeDifficulty ?? DEFAULT_JUDGE_DIFFICULTY;
  const bandFollowDrummer = player?.prefs.bandFollowDrummer ?? false;
  useEffect(() => {
    trainer.engine.setBandFollowDrummer(bandFollowDrummer);
  }, [trainer.engine, bandFollowDrummer]);
  const playing = trainer.hud.playing;
  useEffect(() => {
    trainer.engine.setVisualOptions({
      noteParticles,
      themeAnimations,
      streakGlow,
    });
  }, [trainer.engine, noteParticles, themeAnimations, streakGlow]);
  useEffect(() => {
    trainer.engine.setJudgeDifficulty(judgeDifficulty);
  }, [trainer.engine, judgeDifficulty]);
  useEffect(() => {
    trainer.engine.setHitWindowPreset(hitWindowPresetForExperienceMode(experienceMode));
  }, [trainer.engine, experienceMode]);
  useEffect(() => {
    trainer.engine.applyGlobalSettings(global.settings);
    trainer.engine.clock.setLatency(effectiveOutputLatencyMs);
  }, [trainer.engine, global.settings, effectiveOutputLatencyMs, trainer.hud.midiDevices]);
  useEffect(() => {
    if (global.settings.audio.drumKitMode !== "acoustic") return;
    return armEarlySamplePreload(trainer.engine.synth);
  }, [trainer.engine, global.settings.audio.drumKitMode]);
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
    if (isLearningActive) dismissSummary(summarySeq);
  }, [isLearningActive, summarySeq, dismissSummary]);

  function openLearn() {
    if (!player) {
      setMenu(false);
      setPicking(true);
      return;
    }
    trainer.engine.clock.pause();
    setMenu(false);
    setNavStack((current) =>
      pushNavigation(current, { kind: "learn", kidsTab: "path", adultTab: "path" }),
    );
  }

  function openDrills() {
    trainer.engine.clock.pause();
    setMenu(false);
    setNavStack((current) =>
      pushNavigation(current, { kind: "drills", context: { ...DEFAULT_DRILLS_CONTEXT } }),
    );
  }

  function openStudio(session: EditorSession | null = null) {
    if (!player) {
      setMenu(false);
      setPicking(true);
      return;
    }
    trainer.engine.clock.pause();
    setMenu(false);
    if (session) {
      studioSessionNonceRef.current += 1;
      const sessionNonce = studioSessionNonceRef.current;
      setNavStack((current) =>
        pushNavigation(current, { kind: "studio-editor", session, sessionNonce }),
      );
      return;
    }
    setNavStack((current) =>
      pushNavigation(current, { kind: "studio-library", filter: "all" }),
    );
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

  function openSongInStudio(request: EditInStudioRequest): EditInStudioResult {
    const profile = currentStudioProfile();
    if (!profile) {
      setMenu(false);
      setPicking(true);
      const error = "Selecione um perfil para abrir o Estúdio.";
      shellToast.show(error);
      return { ok: false, error };
    }
    try {
      const source = resolveActiveStudioSource({
        studioSong: activeStudioSongRef.current,
        song: trainer.chart,
        score: trainer.engine.loop.score,
        presetId: trainer.presetId,
        fallbackPassage: request.passage ?? null,
        experienceMode,
        extraStageUnlocked: Boolean(player?.extraStageUnlocked),
        sourceSongId: activeSongEntry?.id,
      });
      if (!source) {
        const error = "Nenhuma música carregada para abrir no Estúdio.";
        shellToast.show(error);
        return { ok: false, error };
      }
      if (request.scope === "excerpt" && request.selection) {
        openStudio(
          openExcerptForkSession(source, request.selection.startBar, request.selection.endBar),
        );
        return { ok: true };
      }
      const focusBar = request.selection?.startBar ?? 0;
      openStudio(openFullSongEditorSession(source, profile, focusBar));
      return { ok: true };
    } catch (caught) {
      const detail = caught instanceof Error ? caught.message : "tente novamente.";
      const error = `Não foi possível abrir esta música no Estúdio: ${detail}`;
      shellToast.show(error);
      return { ok: false, error };
    }
  }

  function editPracticeInStudio(passage: WaitPassage) {
    try {
      if (!passage) {
        shellToast.show("Nenhum treino carregado para abrir no Estúdio.");
        return;
      }
      openStudio(openPracticeForkSession(passageToChart(passage), passage.title));
    } catch (caught) {
      const detail = caught instanceof Error ? caught.message : "tente novamente.";
      shellToast.show(`Não foi possível abrir o treino no Estúdio: ${detail}`);
    }
  }

  async function playStudioChart(chart: SongChart, loop: boolean, song: LibrarySong | null = null, editorReturn?: ReturnToEditor) {
    const playable = chartToSong(chart);
    const audio = chartPlaybackAudio(chart);
    activeStudioSongRef.current = song;
    if (editorReturn) {
      const preservedStack = updateTopNavigation(navStack, (entry) =>
        entry.kind === "studio-editor" ? { ...entry, session: editorReturn.session } : entry,
      );
      setReturnToEditor({ editorReturn, stack: preservedStack });
    } else {
      setReturnToEditor(null);
    }
    setNavStack(resetNavigationToGame());
    await trainer.openImported(playable, audio);
    if (loop) {
      const last = chart.notes.reduce((max, note) => Math.max(max, note.timeSec), 0);
      const barSec = (60 / chart.bpm) * (chart.timeSignature[0] || 4);
      trainer.applyLoop({ aSec: 0, bSec: Math.max(0.5, last + barSec), enabled: true });
    }
  }

  function resumeEditorFromGame() {
    if (!returnToEditor) return;
    trainer.engine.clock.pause();
    studioSessionNonceRef.current += 1;
    const nextNonce = studioSessionNonceRef.current;
    const restored = updateTopNavigation(returnToEditor.stack, (entry) =>
      entry.kind === "studio-editor"
        ? { ...entry, session: returnToEditor.editorReturn.session, sessionNonce: nextNonce }
        : entry,
    );
    setNavStack(restored);
    setReturnToEditor(null);
  }

  async function openLocalSong(song: Song, chartId?: string, opts?: { record?: boolean }) {
    activeStudioSongRef.current = null;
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
    activeStudioSongRef.current = null;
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
    setNavStack(resetNavigationToGame());
    activeStudioSongRef.current = null;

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
          setNavStack(resetNavigationToGame());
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
      setNavStack(resetNavigationToGame());
      setMenu(false);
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
    trainer.adoptPieces(prefs.enabledPieces);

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

  const traceContextRef = useRef({
    songTitle: "",
    bpm: 120,
    mode: "play" as TraceMode,
    outputLatencyMs: 0,
    crosstalkEnabled: true,
    minVelocity: 4,
    debounceMs: 25,
    isPlaying: false,
  });
  const activeTraceMode: TraceMode = isLearningActive
    ? "learn"
    : topRoute.kind === "game-wait" || topRoute.kind === "drills"
      ? "train"
      : "play";
  traceContextRef.current = {
    songTitle: trainer.chart
      ? trainer.chart.artist
        ? `${trainer.chart.artist} — ${trainer.chart.title}`
        : trainer.chart.title
      : (scoreById(trainer.presetId)?.title ?? currentSongEntry.title),
    bpm: trainer.chart?.tempo[0]?.bpm ?? scoreById(trainer.presetId)?.bpm ?? trainer.bpm,
    mode: activeTraceMode,
    outputLatencyMs: effectiveOutputLatencyMs,
    crosstalkEnabled: global.settings.midi.crosstalkFilter,
    minVelocity: global.settings.midi.minVelocity,
    debounceMs: global.settings.midi.debounceMs,
    isPlaying: trainer.hud.playing || Boolean(trainer.hud.countIn),
  };
  useEffect(() => {
    hitTrace.setContextProvider(() => traceContextRef.current);
    return () => hitTrace.setContextProvider(null);
  }, []);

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

  const handleReconnectMidi = useCallback(() => {
    void trainer.engine.reconnectMidi();
  }, [trainer.engine]);

  const handleTestMetronome = useCallback(() => {
    void trainer.engine.playMetronomeTest(100);
  }, [trainer.engine]);

  const commitSessionSync = useCallback((updater: (prev: SessionSyncByProfile) => SessionSyncByProfile) => {
    setSessionSync((prev) => {
      const next = updater(prev);
      writeSessionSyncByProfile(next);
      return next;
    });
  }, []);

  const handlePatchGlobalAudio = useCallback(
    (patch: Parameters<typeof global.patchAudio>[0]) => {
      const updated = global.patchAudio(patch);
      if (patch.latencyMs !== undefined || patch.outputLatencyByProfile !== undefined) {
        const targetProfile = updated.audio.outputProfile;
        commitSessionSync((prev) => ({
          ...prev,
          [targetProfile]: { ...prev[targetProfile], overrideMs: null },
        }));
        setSyncActionBanner(null);
      }
    },
    [commitSessionSync, global],
  );

  const handleToggleOutputProfile = useCallback(() => {
    const nextProfile = global.settings.audio.outputProfile === "bluetooth" ? "wired" : "bluetooth";
    const updated = global.patchAudio({ outputProfile: nextProfile });
    const ms = resolveEffectiveLatencyMs(nextProfile, updated.audio.latencyMs, sessionSync);
    setSyncActionBanner(null);
    shellToast.show(
      nextProfile === "bluetooth"
        ? `Saída Bluetooth (~${ms} ms) · retorno dos pads desligado`
        : `Saída Cabo P2 (${ms} ms)`,
      3200,
    );
  }, [global, sessionSync, shellToast]);

  const handleOpenResync = useCallback(
    (songBpm = 100) => {
      if (trainer.engine.clock.playing && !trainer.engine.clock.paused) {
        trainer.engine.clock.pause();
      }
      setSyncActionBanner(null);
      setSyncOverlay({ bpm: songBpm, resumePlay: null });
    },
    [trainer.engine],
  );

  const handlePlayWithSessionSync = useCallback(
    (songBpm: number, proceed: () => void) => {
      const profileId = global.settings.audio.outputProfile;
      const shouldPrompt =
        global.settings.audio.sessionSyncOnFirstPlay && !sessionSync[profileId]?.synced;
      if (shouldPrompt) {
        setSyncActionBanner(null);
        setSyncOverlay({ bpm: songBpm, resumePlay: proceed });
        return;
      }
      proceed();
    },
    [global.settings.audio.outputProfile, global.settings.audio.sessionSyncOnFirstPlay, sessionSync],
  );

  const audioSessionValue = useMemo<AudioSessionContextValue>(
    () => ({
      outputProfile: activeOutputProfile,
      outputLatencyMs: effectiveOutputLatencyMs,
      toggleOutputProfile: handleToggleOutputProfile,
      openResync: handleOpenResync,
      runWithSessionSync: handlePlayWithSessionSync,
    }),
    [
      activeOutputProfile,
      effectiveOutputLatencyMs,
      handleOpenResync,
      handlePlayWithSessionSync,
      handleToggleOutputProfile,
    ],
  );

  const handleSessionSyncComplete = useCallback(
    (verdict: Extract<SessionSyncVerdict, { status: "ok_keep" | "updated" }>) => {
      const profileId = global.settings.audio.outputProfile;
      const savedMs = global.settings.audio.latencyMs;
      const prevEffectiveMs = effectiveOutputLatencyMs;
      const resume = syncOverlay?.resumePlay ?? null;
      setSyncOverlay(null);

      if (verdict.status === "ok_keep") {
        commitSessionSync((prev) => ({
          ...prev,
          [profileId]: { synced: true, overrideMs: prev[profileId].overrideMs },
        }));
        shellToast.show(`Sincronia OK (${prevEffectiveMs} ms)`, 2600, "success");
      } else {
        commitSessionSync((prev) => ({
          ...prev,
          [profileId]: { synced: true, overrideMs: verdict.appliedMs },
        }));
        trainer.engine.clock.setLatency(verdict.appliedMs);
        setSyncActionBanner({
          profile: profileId,
          measuredMs: verdict.appliedMs,
          previousMs: prevEffectiveMs,
          savedProfileMs: savedMs,
        });
      }
      resume?.();
    },
    [commitSessionSync, effectiveOutputLatencyMs, global.settings.audio.latencyMs, global.settings.audio.outputProfile, shellToast, syncOverlay, trainer.engine.clock],
  );

  const handleSessionSyncSkip = useCallback(() => {
    const profileId = global.settings.audio.outputProfile;
    const resume = syncOverlay?.resumePlay ?? null;
    setSyncOverlay(null);
    commitSessionSync((prev) => ({
      ...prev,
      [profileId]: { ...prev[profileId], synced: true },
    }));
    resume?.();
  }, [commitSessionSync, global.settings.audio.outputProfile, syncOverlay]);

  const handleTestSound = useCallback(async () => {
    return trainer.engine.playSoundTest();
  }, [trainer.engine]);

  const openFinalBoss = useCallback(async () => {
    activeStudioSongRef.current = null;
    startTheme.fadeOut();
    setMenu(false);
    setNavStack(resetNavigationToGame());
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
    activeStudioSongRef.current = null;
    startTheme.fadeOut();
    setMenu(false);
    setNavStack(resetNavigationToGame());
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

  // Evaluate/save full-song BestRun (reading previousBest before persisting) and check Final Boss Extra Stage unlock
  const lastCheckedSummarySeqRef = useRef(0);
  const [summaryBestRun, setSummaryBestRun] = useState<{
    seq: number;
    comparison: BestRunComparison;
  } | null>(null);
  useEffect(() => {
    const summary = trainer.hud.summary;
    const seq = trainer.hud.summarySeq;
    if (!player || !summary || seq === 0 || isLearningActive || seq === lastCheckedSummarySeqRef.current) return;
    lastCheckedSummarySeqRef.current = seq;

    const activePieceSet = new Set(trainer.activePieces);
    const scoreNotes = trainer.engine.loop.score?.notes ?? [];
    const eligibleNoteCount = scoreNotes.filter((n) => activePieceSet.has(n.piece)).length;
    const eligibleForRecord = isFullSongRunEligible({
      summary,
      hasManualSelection: mainSelectionRef.current != null,
      hasLoopMarks: Boolean(trainer.loop.enabled || trainer.loop.aSec != null || trainer.loop.bSec != null),
      eligibleNoteCount,
    });
    const recordKey = bestRunKey({
      songId: currentSongEntry.id,
      experienceMode,
      judgeDifficulty,
    });
    const comparison = profiles.store.recordBestRun(player.id, recordKey, summary, {
      eligibleForRecord,
    });
    setSummaryBestRun({ seq, comparison });
    let shouldRefreshProfiles = comparison.didSave;

    if (currentSongEntry.id === localChartSongId(FINAL_BOSS_ID)) {
      const expectedNotes = trainer.engine.loop.score?.notes.length;
      if (isPerfectFinalBossClear(summary, expectedNotes)) {
        const unlockedNow = profiles.store.unlockExtraStage(player.id);
        if (unlockedNow) {
          shouldRefreshProfiles = true;
          shellToast.show(`⚡ 100% PERFEITO! EXTRA STAGE secreto desbloqueado: ${EXTRA_STAGE_TITLE}!`);
        }
      }
    }
    if (shouldRefreshProfiles) profiles.refresh();
  }, [
    currentSongEntry.id,
    experienceMode,
    isLearningActive,
    judgeDifficulty,
    player,
    profiles,
    shellToast,
    trainer.activePieces,
    trainer.engine.loop.score?.notes,
    trainer.hud.summary,
    trainer.hud.summarySeq,
    trainer.loop.aSec,
    trainer.loop.bSec,
    trainer.loop.enabled,
  ]);

  const handleCloseSummary = useCallback(() => {
    trainer.setDismissedSummary(trainer.hud.summarySeq);
    const sel = mainSelectionRef.current;
    const firstBar = sel != null ? Math.min(sel.start, sel.end) : null;
    trainer.engine.resetAfterSummary(firstBar);
  }, [trainer]);

  const handleBindKeyboardKey = useCallback(
    (piece: PieceId, code: string) => {
      const store = trainer.engine.input.bindings;
      const existing = store.book[piece];
      for (let idx = existing.length - 1; idx >= 0; idx -= 1) {
        if (existing[idx]?.kind === "keyboard") store.remove(piece, idx);
      }
      store.add(piece, { kind: "keyboard", code });
      setMapRev((value) => value + 1);
    },
    [trainer.engine.input.bindings],
  );

  const handleResetBindings = useCallback(() => {
    trainer.engine.input.resetPadMap();
    setMapRev((value) => value + 1);
  }, [trainer.engine.input]);

  const handleSelectionChange = useCallback((selection: { start: number; end: number } | null) => {
    mainSelectionRef.current = selection;
  }, []);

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
      <AudioSessionProvider value={audioSessionValue}>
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
        style={
          customSheetPaper
            ? ({
                "--dt-staff-paper": customSheetPaper.bg,
                "--sheet": customSheetPaper.bg,
                "--dt-staff-line": customSheetPaper.line,
                "--dt-staff-notehead": customSheetPaper.ink,
                "--sheet-ink": customSheetPaper.ink,
              } as CSSProperties)
            : undefined
        }
      >
        <GameScreen
          trainer={trainer}
          pro={player?.prefs.pro ?? false}
          laneLayout={player?.prefs.laneLayout ?? "song"}
          noteStyle={ui.noteStyle}
          onNoteStyle={ui.setNoteStyle}
          sheetForm={ui.sheetForm}
          sheetDock={ui.sheetDock}
          onSheetDock={ui.setSheetDock}
          bottomSheetFlow={ui.bottomSheetFlow}
          onBottomSheetFlow={ui.setBottomSheetFlow}
          colors={colors}
          covered={topRoute.kind !== "game" && topRoute.kind !== "game-wait"}
          controlledWaitPassage={topRoute.kind === "game-wait" ? topRoute.passage : null}
          onOpenWaitPassage={(passage, selection) =>
            setNavStack((current) => pushNavigation(current, { kind: "game-wait", passage, selection }))
          }
          onCloseWaitPassage={popNav}
          onSelectionChange={handleSelectionChange}
          canForkCopy={Boolean(player)}
          onForkCopy={() => openSongInStudio({ scope: "full", selection: null })}
          onEditInStudio={(request) => openSongInStudio(request)}
          onReturnToEditor={returnToEditor ? resumeEditorFromGame : undefined}
          countAnimation={player?.prefs.countInAnimation ?? isKidsMode}
          accessory={accessory}
          experienceMode={experienceMode}
          theme={theme}
          mascotChoice={player?.mascotId ?? "random"}
          showSideMascot={showSideMascot}
          sheetBgColor={sheetBgColor}
          onSessionMascotChange={setActiveSessionMascot}
          useUniversalStickingNotation={player?.prefs.useUniversalStickingNotation ?? true}
          leftHanded={player?.prefs.leftHanded ?? false}
          autoStickingDefault={player?.prefs.autoStickingDefault ?? false}
          locale={global.settings.system.locale}
          judgeDifficulty={judgeDifficulty}
          onJudgeDifficulty={(next) => save({ judgeDifficulty: next })}
          outputProfile={activeOutputProfile}
          outputLatencyMs={effectiveOutputLatencyMs}
          onToggleOutputProfile={handleToggleOutputProfile}
          onResyncSession={handleOpenResync}
          onPlayOverride={handlePlayWithSessionSync}
          masterVolume={global.settings.audio.masterVolume}
          masterMuted={global.settings.audio.masterMuted}
          onMasterVolume={(volume) =>
            handlePatchGlobalAudio({
              masterVolume: volume,
              ...(volume > 0 && global.settings.audio.masterMuted ? { masterMuted: false } : {}),
            })
          }
          onToggleMasterMute={() =>
            handlePatchGlobalAudio({ masterMuted: !global.settings.audio.masterMuted })
          }
          onEnabledPiecesChange={(next) => save({ enabledPieces: next })}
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
            onDrills={() => openDrills()}
            onMapping={() => { setMenu(false); setMapping(true); }}
            onSettings={() => { setMenu(false); setSettings(true); }}
            onHelp={() => { setMenu(false); setHelp(true); }}
            onTheme={(next) => {
              if (!player) return;
              const res = profiles.store.patchAppearance(player.id, { themeId: next, theme: next });
              if (res.ok) profiles.refresh();
            }}
            onProfiles={() => { setMenu(false); setNavStack(resetNavigationToGame()); setPicking(true); }}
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
        {(topRoute.kind === "studio-library" || topRoute.kind === "studio-editor") && player ? (
          <StudioScreen
            key={topRoute.kind === "studio-editor" ? `session-${topRoute.sessionNonce}` : "library"}
            view={topRoute.kind === "studio-editor" ? "editor" : "library"}
            profile={{
              id: player.id,
              name: player.name,
              experienceMode,
              themeId: theme,
            }}
            experienceMode={experienceMode}
            extraStageUnlocked={Boolean(player.extraStageUnlocked)}
            initialSession={topRoute.kind === "studio-editor" ? topRoute.session : null}
            controlledFilter={topRoute.kind === "studio-library" ? topRoute.filter : undefined}
            onFilterChange={(filter) =>
              setNavStack((current) =>
                updateTopNavigation(current, (entry) =>
                  entry.kind === "studio-library" ? { ...entry, filter } : entry,
                ),
              )
            }
            onOpenEditorSession={(session) => openStudio(session)}
            onSessionSaved={(saved) =>
              setNavStack((current) =>
                updateTopNavigation(current, (entry) =>
                  entry.kind === "studio-editor" ? { ...entry, session: saved } : entry,
                ),
              )
            }
            engine={trainer.engine}
            colors={colors}
            colored={trainer.coloredNotes}
            onColored={trainer.setColoredNotes}
            onClose={() => {
              popNav();
              setReturnToEditor(null);
            }}
            onPlayChart={(chart, loop, song, editorReturn) => void playStudioChart(chart, loop, song, editorReturn)}
          />
        ) : null}
        {topRoute.kind === "drills" || topRoute.kind === "drills-wait" ? (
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
            navContext={drillsNavEntry?.kind === "drills" ? drillsNavEntry.context : DEFAULT_DRILLS_CONTEXT}
            onNavContextChange={(patch) =>
              setNavStack((current) =>
                updateTopNavigation(current, (entry) =>
                  entry.kind === "drills" ? { ...entry, context: { ...entry.context, ...patch } } : entry,
                ),
              )
            }
            controlledSession={topRoute.kind === "drills-wait" ? topRoute.session : null}
            onOpenSession={(session) =>
              setNavStack((current) => pushNavigation(current, { kind: "drills-wait", session }))
            }
            onUpdateSession={(session) =>
              setNavStack((current) =>
                session
                  ? updateTopNavigation(current, (entry) =>
                      entry.kind === "drills-wait" ? { ...entry, session } : entry,
                    )
                  : popNavigation(current),
              )
            }
            onCloseSession={popNav}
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
            onBack={popNav}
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
            showSideMascot={showSideMascot}
            noteParticles={noteParticles}
            themeAnimations={themeAnimations}
            streakGlow={streakGlow}
            sheetBgColor={sheetBgColor}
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
            bandFollowDrummer={player.prefs.bandFollowDrummer}
            bindingBook={trainer.engine.input.bindings.book}
            globalSettings={global.settings}
            midiDevices={trainer.hud.midiDevices}
            midiSelectedId={trainer.hud.midiSelectedId}
            midiStatus={trainer.hud.midiStatus}
            midiError={trainer.hud.midiError}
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
            onShowSideMascot={(on) => save({ showSideMascot: on })}
            onNoteParticles={(on) => save({ noteParticles: on, visualEffects: on || themeAnimations })}
            onThemeAnimations={(on) => save({ themeAnimations: on, visualEffects: on || noteParticles })}
            onStreakGlow={(on) => save({ streakGlow: on })}
            onSheetBgColor={(hex) => save({ sheetBgColor: hex })}
            onRegion={(choice) => save({ region: choice })}
            onFestivity={(choice) => save({ festivity: choice })}
            onVisualEffects={(on) => save({ visualEffects: on, noteParticles: on, themeAnimations: on })}
            onJudgeDifficulty={(next) => save({ judgeDifficulty: next })}
            onUniversalStickingNotation={(on) => save({ useUniversalStickingNotation: on })}
            onLeftHanded={(on) => save({ leftHanded: on })}
            onAutoStickingDefault={(on) => save({ autoStickingDefault: on })}
            onShowGrooveCard={(on) => save({ showGrooveCard: on })}
            onBandFollowDrummer={(on) => save({ bandFollowDrummer: on })}
            onBindKeyboardKey={handleBindKeyboardKey}
            onResetBindings={handleResetBindings}
            onOpenPadMapping={() => {
              setSettings(false);
              setMapping(true);
            }}
            onSelectMidiDevice={handleSelectMidiDevice}
            onRefreshMidiDevices={handleRefreshMidiDevices}
            onReconnectMidi={handleReconnectMidi}
            onPatchGlobalMidi={global.patchMidi}
            onPatchGlobalAudio={handlePatchGlobalAudio}
            onPatchGlobalSystem={global.patchSystem}
            onTestMetronome={handleTestMetronome}
            onTestSound={() => void handleTestSound()}
            calibrationHost={trainer.engine}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onClearCache={clearAppCache}
            onClose={() => setSettings(false)}
          />
        ) : null}
        {isLearningActive && player ? (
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
            controlledKidsTab={learnNavEntry?.kind === "learn" ? learnNavEntry.kidsTab : "path"}
            onKidsTabChange={(kidsTab) =>
              setNavStack((current) =>
                updateTopNavigation(current, (entry) =>
                  entry.kind === "learn" ? { ...entry, kidsTab } : entry,
                ),
              )
            }
            controlledAdultTab={learnNavEntry?.kind === "learn" ? learnNavEntry.adultTab : "path"}
            onAdultTabChange={(adultTab) =>
              setNavStack((current) =>
                updateTopNavigation(current, (entry) =>
                  entry.kind === "learn" ? { ...entry, adultTab } : entry,
                ),
              )
            }
            controlledLessonId={topRoute.kind === "learn-wait" ? topRoute.lessonId : null}
            onOpenLesson={(lessonId) =>
              setNavStack((current) => pushNavigation(current, { kind: "learn-wait", lessonId }))
            }
            onCloseLesson={popNav}
            onEditInStudio={(passage) => editPracticeInStudio(passage)}
            onClose={() => {
              popNav();
              profiles.refresh();
            }}
          />
        ) : null}
        {help ? (
          <Modal title="Como tocar" onClose={() => setHelp(false)}>
            <p>Toque em Tocar. O personagem conta e a música começa. Bata no pad quando a nota chegar na linha. O loop repete o trecho. A velocidade deixa mais devagar sem mudar o som.</p>
          </Modal>
        ) : null}
        {!hasNavigationKind(navStack, "learn") && trainer.openSummary ? (
          <Modal title="Resumo da música" className="is-summary-modal" onClose={handleCloseSummary}>
            <SummaryModal
              summary={trainer.openSummary}
              experienceMode={experienceMode}
              comparison={
                summaryBestRun?.seq === trainer.hud.summarySeq ? summaryBestRun.comparison : null
              }
              mascotId={activeSessionMascot}
              showMascot={showSideMascot}
              onClose={handleCloseSummary}
              onReplay={() => {
                trainer.setDismissedSummary(trainer.hud.summarySeq);
                void trainer.engine.replay();
              }}
            />
          </Modal>
        ) : null}
        {picking || !player ? (
          <ProfilePicker
            players={profiles.players}
            activeId={player?.id ?? null}
            store={profiles.store}
            midiDevices={trainer.hud.midiDevices}
            midiSelectedId={trainer.hud.midiSelectedId}
            midiStatus={trainer.hud.midiStatus}
            onReconnectMidi={handleReconnectMidi}
            themePlaying={startTheme.isPlaying}
            themeMutedByVolume={startTheme.mutedByVolume}
            onToggleThemeMusic={startTheme.toggle}
            onReadThemeFrequency={startTheme.readFrequencyData}
            onOpenGlobalSettings={(tab = "midi") => setGlobalModalTab(tab)}
            onChange={profiles.refresh}
            onDone={() => {
              startTheme.fadeOut();
              if (global.settings.audio.drumKitMode === "acoustic") {
                void trainer.engine.synth.preloadSamples();
              }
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
            midiError={trainer.hud.midiError}
            midiMonitor={trainer.hud.midiMonitor}
            lastMidiEvent={trainer.hud.lastMidiEvent}
            profileCount={profiles.players.length}
            onSelectDevice={handleSelectMidiDevice}
            onRefreshDevices={handleRefreshMidiDevices}
            onReconnectMidi={handleReconnectMidi}
            onOpenPadMapping={() => setMapping(true)}
            onPatchMidi={global.patchMidi}
            onPatchAudio={handlePatchGlobalAudio}
            onPatchSystem={global.patchSystem}
            onTestMetronome={handleTestMetronome}
            onTestSound={() => void handleTestSound()}
            calibrationHost={trainer.engine}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onClearCache={clearAppCache}
            onClose={() => setGlobalModalTab(null)}
          />
        ) : null}
        {syncOverlay ? (
          <SessionSyncOverlay
            profile={activeOutputProfile}
            savedLatencyMs={global.settings.audio.latencyMs}
            suggestedBpm={syncOverlay.bpm}
            host={trainer.engine}
            onComplete={handleSessionSyncComplete}
            onSkip={handleSessionSyncSkip}
          />
        ) : null}
        {syncActionBanner ? (
          <div className="session-sync-action-bar" role="status" aria-live="polite" data-screen="session-sync-banner">
            <span className="session-sync-action-text">
              Sincronia da sessão ({AUDIO_OUTPUT_PROFILE_META[syncActionBanner.profile].shortBadge}):{" "}
              <strong>{syncActionBanner.measuredMs} ms</strong>{" "}
              <small>(anterior: {syncActionBanner.previousMs} ms)</small>
            </span>
            <div className="session-sync-action-btns">
              <button
                type="button"
                className="session-sync-mini-btn is-accent"
                onClick={() => {
                  const target = syncActionBanner;
                  handlePatchGlobalAudio({
                    outputProfile: target.profile,
                    latencyMs: target.measuredMs,
                  });
                  setSyncActionBanner(null);
                  shellToast.show(
                    `${AUDIO_OUTPUT_PROFILE_META[target.profile].label} salvo em ${target.measuredMs} ms`,
                    2800,
                    "success",
                  );
                }}
              >
                Salvar no perfil
              </button>
              <button
                type="button"
                className="session-sync-mini-btn"
                onClick={() => {
                  const target = syncActionBanner;
                  const restoreOverride =
                    target.previousMs === target.savedProfileMs ? null : target.previousMs;
                  commitSessionSync((prev) => ({
                    ...prev,
                    [target.profile]: { synced: true, overrideMs: restoreOverride },
                  }));
                  trainer.engine.clock.setLatency(target.previousMs);
                  setSyncActionBanner(null);
                  shellToast.show(`Mantido em ${target.previousMs} ms`, 2400);
                }}
              >
                Manter anterior / Desfazer
              </button>
              <button
                type="button"
                className="session-sync-mini-close"
                aria-label="Fechar aviso de sincronia"
                onClick={() => setSyncActionBanner(null)}
              >
                ✕
              </button>
            </div>
          </div>
        ) : null}
      </div>
      <HitTraceFloatingPill hidden={topRoute.kind === "game"} />
      <ToastMessage message={shellToast.message} theme={theme} onDismiss={shellToast.dismiss} />
      <span hidden data-map-rev={mapRev} />
      </AudioSessionProvider>
    </ThemeProvider>
  );
}
