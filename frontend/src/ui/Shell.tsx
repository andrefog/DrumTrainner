import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { songIdentity } from "../charts/library";
import { useLocalCharts } from "../charts/useCharts";
import { downloadChart } from "../enchor/client";
import { sngFileName, type DrumChartHit } from "../enchor/map";
import { waitPassToSessionSummary } from "../engine/waitMode";
import type { KitProfileId } from "../input/kitProfile";
import { DEFAULT_JUDGE_DIFFICULTY, type JudgeDifficultyId } from "../judge/difficulty";
import { COPY } from "../learn/copy";
import { progressProfile } from "../learn/profile";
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
import { KidBackdrop } from "./kid/KidBackdrop";
import { scoreById } from "../score/catalog";
import { ThemeProvider } from "../theme/ThemeProvider";
import type { ThemeId } from "../theme/themes";
import type { VisualMode } from "../types/score";
import { filesToNamed } from "../import/ChartImport";
import { useProfiles } from "../profiles/useProfiles";
import { REGION_LABEL } from "../region/region";
import { activeFestivity } from "../seasonal/registry";
import { SeasonalLayer } from "../seasonal/SeasonalLayer";
import { pickCountCharacter, resolveCountCharacter } from "./countIn/cast";
import { ChartEditor } from "./ChartEditor";
import { GameScreen } from "./GameScreen";
import { AppMenu } from "./AppMenu";
import { MappingDialog } from "./MappingDialog";
import { Modal } from "./Modal";
import { ProfilePicker } from "./ProfilePicker";
import { SettingsDialog } from "./SettingsDialog";
import { SummaryModal } from "./SummaryModal";
import { TrainingPage } from "./TrainingPage";
import { usePieceColors } from "./usePieceColors";
import { useTrainer } from "./useTrainer";
import { useUiPrefs } from "./useUiPrefs";

export function Shell() {
  const trainer = useTrainer();
  const ui = useUiPrefs();
  const profiles = useProfiles();
  const [picking, setPicking] = useState(true);
  const [menu, setMenu] = useState(false);
  const [drills, setDrills] = useState(false);
  const [mapping, setMapping] = useState(false);
  const [settings, setSettings] = useState(false);
  const [help, setHelp] = useState(false);
  const [learning, setLearning] = useState(false);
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
  const { colors, setColor, reset } = usePieceColors(colorProfile);
  const applied = useRef<{ id: string; engine: typeof trainer.engine } | null>(null);
  const player = profiles.active;
  const activeProfileId = player?.id ?? null;
  const activeSongEntry = activeSongHolder.profileId === activeProfileId ? activeSongHolder.entry : null;
  const shelf = useSongShelf(activeProfileId);
  const rawTheme: ThemeId = player?.prefs.theme ?? "infantil";
  const theme: ThemeId =
    player?.kind === "adult"
      ? rawTheme === "infantil" ? "claro" : rawTheme
      : "infantil";
  // Region detection only chose the festive calendar. It stays off with activeFestivity.
  const festivity = activeFestivity(player?.prefs.festivity ?? "auto", new Date(), "outro");
  const [infantilCount] = useState(pickCountCharacter);
  const character = theme === "infantil" ? infantilCount : resolveCountCharacter(player?.prefs.countCharacter ?? "auto", theme);
  const accessory = festivity === "natal" ? "hat" as const : null;
  const subtle = Boolean(player?.prefs.pro);
  const visualEffects = theme === "infantil" ? (player?.prefs.visualEffects ?? true) : true;
  const judgeDifficulty: JudgeDifficultyId = player?.prefs.judgeDifficulty ?? DEFAULT_JUDGE_DIFFICULTY;
  const crosstalkFilter = player?.prefs.crosstalkFilter ?? true;
  const playing = trainer.hud.playing;
  useEffect(() => {
    trainer.engine.setVisualEffects(visualEffects);
  }, [trainer.engine, visualEffects]);
  useEffect(() => {
    trainer.engine.setJudgeDifficulty(judgeDifficulty);
  }, [trainer.engine, judgeDifficulty]);
  useEffect(() => {
    trainer.engine.setCrosstalkFilter(crosstalkFilter);
  }, [trainer.engine, crosstalkFilter]);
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
    setLearning(true);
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
    trainer.setHitSound(prefs.hitSound);
    trainer.engine.clock.setHitSound(prefs.hitSound);
    trainer.setLatency(prefs.latency);
    trainer.engine.clock.setLatency(prefs.latency);
    trainer.engine.stems.setMaster(prefs.volume);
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
    <ThemeProvider theme={theme}>
      {theme === "infantil" ? <KidBackdrop quiet={playing} /> : null}
      <SeasonalLayer id={festivity} subtle={subtle || playing} still={playing} />
      <div id="app" data-pro={player?.prefs.pro ? "on" : "off"} data-note-style={ui.noteStyle} data-theme={theme} data-playing={playing ? "1" : "0"} data-festivity={festivity ?? "off"}>
        <GameScreen
          trainer={trainer}
          pro={player?.prefs.pro ?? false}
          laneLayout={player?.prefs.laneLayout ?? "song"}
          noteStyle={ui.noteStyle}
          onNoteStyle={ui.setNoteStyle}
          sheetForm={ui.sheetForm}
          colors={colors}
          covered={drills || learning}
          countAnimation={player?.prefs.countInAnimation ?? true}
          character={character}
          accessory={accessory}
          theme={theme}
          useUniversalStickingNotation={player?.prefs.useUniversalStickingNotation ?? true}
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
            theme={theme}
            error={menuError}
            onClose={() => setMenu(false)}
            onFile={(file) => void openFile(file)}
            onPackage={(file, hit) => void openNamed([file], hit)}
            onDrills={() => { setMenu(false); setDrills(true); }}
            onMapping={() => { setMenu(false); setMapping(true); }}
            onSettings={() => { setMenu(false); setSettings(true); }}
            onHelp={() => { setMenu(false); setHelp(true); }}
            onTheme={(next) => save({ theme: next })}
            onProfiles={() => { setMenu(false); setLearning(false); setPicking(true); }}
            onLearn={() => openLearn()}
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
        {drills ? (
          <TrainingPage
            theme={theme}
            engine={trainer.engine}
            colors={colors}
            colored={trainer.coloredNotes}
            initialEnabledPieces={trainer.activePieces}
            initialMetronome={trainer.metronome}
            noteStyle={ui.noteStyle}
            onNoteStyle={ui.setNoteStyle}
            useUniversalStickingNotation={player?.prefs.useUniversalStickingNotation ?? true}
            songsProgress={player?.songs}
            lessonsProgress={player?.lessons}
            onDrillPassComplete={(drill, report) => {
              const saved = profiles.store.recordSong(
                presetSongId(drill.id),
                "full",
                {
                  bpmMin: Math.max(40, drill.bpm - 20),
                  bpmTarget: drill.bpm,
                  goal: { minStars: 2, minAccuracy: 75, passesAtTarget: 1 },
                },
                waitPassToSessionSummary(report),
                report.bpm,
              );
              if (!saved.ok) return null;
              profiles.refresh();
              return { stars: saved.review.stars, accuracy: saved.review.accuracy };
            }}
            onBack={() => setDrills(false)}
          />
        ) : null}
        {mapping ? (
          <MappingDialog
            devices={trainer.hud.midiDevices}
            selectedId={trainer.hud.midiSelectedId}
            learnPiece={trainer.hud.learnPiece}
            book={trainer.engine.input.bindings.book}
            colors={colors}
            onSelect={(id) => trainer.engine.input.selectDevice(id)}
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
            hitSound={trainer.hitSound}
            startMode={trainer.startMode}
            latency={trainer.latency}
            zoom={trainer.zoom}
            laneLayout={player.prefs.laneLayout}
            colored={trainer.coloredNotes}
            pro={player.prefs.pro}
            countIn={player.prefs.countIn}
            countInAnimation={player.prefs.countInAnimation}
            countCharacter={player.prefs.countCharacter}
            theme={theme}
            regionChoice={player.prefs.region}
            regionLabel={player.prefs.region === "auto" ? "Automático" : REGION_LABEL[player.prefs.region]}
            regionAutomatic={false}
            festivity={player.prefs.festivity}
            visualEffects={player.prefs.visualEffects}
            judgeDifficulty={judgeDifficulty}
            crosstalkFilter={crosstalkFilter}
            useUniversalStickingNotation={player.prefs.useUniversalStickingNotation}
            volume={player.prefs.volume}
            onHitSound={(on) => {
              trainer.setHitSound(on);
              trainer.engine.clock.setHitSound(on);
              save({ hitSound: on });
            }}
            onStartMode={(mode) => {
              trainer.setStartMode(mode);
              trainer.engine.setStartMode(mode);
            }}
            onLatency={(ms) => {
              trainer.setLatency(ms);
              trainer.engine.clock.setLatency(ms);
              save({ latency: ms });
            }}
            onZoom={(value) => {
              trainer.setZoom(value);
              trainer.engine.setZoom(value);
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
            onCrosstalkFilter={(on) => save({ crosstalkFilter: on })}
            onUniversalStickingNotation={(on) => save({ useUniversalStickingNotation: on })}
            onVolume={(value) => {
              trainer.engine.stems.setMaster(value);
              save({ volume: value });
            }}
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
            theme={theme}
            onTheme={(next) => save({ theme: next })}
            accessory={accessory}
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
            onChange={profiles.refresh}
            onDone={() => setPicking(false)}
          />
        ) : null}
      </div>
      <span hidden data-map-rev={mapRev} />
    </ThemeProvider>
  );
}
