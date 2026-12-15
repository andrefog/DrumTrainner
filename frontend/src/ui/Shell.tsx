import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { songIdentity } from "../charts/library";
import { useLocalCharts } from "../charts/useCharts";
import type { KitProfileId } from "../input/kitProfile";
import { COPY } from "../learn/copy";
import { progressProfile } from "../learn/profile";
import { useLearnBridge } from "../learn/ui/bridge";
import { LearnScreen } from "../learn/ui/LearnScreen";
import { SongLearn } from "../learn/ui/SongLearn";
import type { Song } from "../song/types";
import { KidDecor } from "./KidDecor";
import { PRESETS } from "../score/presets";
import { ThemeProvider } from "../theme/ThemeProvider";
import type { ThemeId } from "../theme/themes";
import type { VisualMode } from "../types/score";
import { filesToNamed } from "../import/ChartImport";
import { useProfiles } from "../profiles/useProfiles";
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
  const [learning, setLearning] = useState<"trail" | "song" | null>(null);
  const charts = useLocalCharts();
  const [menuError, setMenuError] = useState("");
  const [mapRev, setMapRev] = useState(0);
  const [colorProfile, setColorProfile] = useState<KitProfileId>("generic");
  const { colors, setColor, reset } = usePieceColors(colorProfile);
  const applied = useRef<string | null>(null);
  const player = profiles.active;
  const theme: ThemeId = player?.prefs.theme ?? "infantil";
  const learn = useLearnBridge(trainer);
  const profile = useMemo(() => progressProfile(profiles.store), [profiles.store]);
  const summarySeq = trainer.hud.summarySeq;
  const dismissSummary = trainer.setDismissedSummary;

  useEffect(() => {
    if (learning) dismissSummary(summarySeq);
  }, [learning, summarySeq, dismissSummary]);

  function openLearn(mode: "trail" | "song") {
    if (!player) {
      setMenu(false);
      setPicking(true);
      return;
    }
    trainer.engine.clock.pause();
    setMenu(false);
    setDrills(false);
    setLearning(mode);
  }

  async function openLocalSong(song: Song) {
    setMenu(false);
    setMenuError("");
    await trainer.openImported(song, { drums: null, backing: null });
  }

  const save = useCallback(
    (patch: Parameters<typeof profiles.save>[1]) => {
      if (!player) return;
      profiles.save(player.id, patch);
    },
    [player, profiles],
  );

  useEffect(() => {
    if (!player || applied.current === player.id) return;
    const switching = applied.current != null;
    applied.current = player.id;
    if (switching) {
      trainer.engine.haltSession();
      setLearning(null);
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
    if (prefs.lastPresetId && PRESETS[prefs.lastPresetId]) trainer.selectPreset(prefs.lastPresetId);
  }, [player, trainer]);

  async function openNamed(named: Awaited<ReturnType<typeof filesToNamed>>) {
    trainer.importer.load(named);
    const song = trainer.importer.songForDisk();
    if (!song) {
      setMenuError(trainer.importer.error || "Não consegui abrir esse arquivo.");
      return;
    }
    setMenuError("");
    setMenu(false);
    setDrills(false);
    await trainer.openImported(song, trainer.importer.playback());
  }

  async function openFile(file: File) {
    await openNamed(await filesToNamed([file]));
  }

  return (
    <ThemeProvider theme={theme}>
      {theme === "infantil" ? <KidDecor /> : null}
      <div id="app" data-pro={player?.prefs.pro ? "on" : "off"} data-note-style={ui.noteStyle} data-theme={theme}>
        <GameScreen
          trainer={trainer}
          pro={player?.prefs.pro ?? false}
          laneLayout={player?.prefs.laneLayout ?? "song"}
          noteStyle={ui.noteStyle}
          sheetForm={ui.sheetForm}
          colors={colors}
          covered={drills || learning != null}
          theme={theme}
          countAnimation={player?.prefs.countInAnimation ?? true}
          learnLabel={trainer.chart ? COPY.song.learnThis : player?.kind === "kid" ? COPY.trail.entry : null}
          onLearn={() => openLearn(trainer.chart ? "song" : "trail")}
          onMenu={() => { setMenuError(""); setMenu(true); }}
          onProfile={setColorProfile}
          onSheetForm={ui.setSheetForm}
          onMetronome={(on) => {
            trainer.setMetronome(on);
            trainer.engine.clock.setMetronome(on);
            save({ metronome: on });
          }}
          onGuide={(on) => {
            trainer.applyGuide(on);
            save({ guide: on });
          }}
          onMode={(mode: VisualMode) => save({ visualMode: mode })}
        />
        {menu ? (
          <AppMenu
            busy={trainer.importer.busy}
            theme={theme}
            error={menuError}
            onClose={() => setMenu(false)}
            onFile={(file) => void openFile(file)}
            onPackage={(file) => void openNamed([file])}
            onDrills={() => { setMenu(false); setDrills(true); }}
            onMapping={() => { setMenu(false); setMapping(true); }}
            onSettings={() => { setMenu(false); setSettings(true); }}
            onTheme={(next) => save({ theme: next })}
            onProfiles={() => { setMenu(false); setLearning(null); setPicking(true); }}
            onLearn={() => openLearn("trail")}
            learnLabel={COPY.trail.entry}
            localCharts={charts.charts}
            onOpenLocal={(song) => void openLocalSong(song)}
            onRenameLocal={charts.rename}
            onRemoveLocal={charts.remove}
          />
        ) : null}
        {drills ? (
          <TrainingPage
            onBack={() => setDrills(false)}
            onPick={(id) => {
              trainer.selectPreset(id);
              save({ lastPresetId: id });
              setDrills(false);
            }}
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
            noteStyle={ui.noteStyle}
            colored={trainer.coloredNotes}
            pro={player.prefs.pro}
            countIn={player.prefs.countIn}
            countInAnimation={player.prefs.countInAnimation}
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
            onNoteStyle={ui.setNoteStyle}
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
            onVolume={(value) => {
              trainer.engine.stems.setMaster(value);
              save({ volume: value });
            }}
            onClose={() => setSettings(false)}
          />
        ) : null}
        {learning === "trail" && player ? (
          <LearnScreen
            progress={profiles.store}
            profile={profile}
            engine={learn.engine}
            pro={player.prefs.pro}
            theme={theme}
            countAnimation={player.prefs.countInAnimation}
            prepare={learn.prepare}
            releaseCanvas={learn.releaseCanvas}
            restoreSong={learn.restoreSong}
            onClose={() => {
              setLearning(null);
              profiles.refresh();
            }}
          />
        ) : null}
        {learning === "song" && player && trainer.chart ? (
          <SongLearn
            song={trainer.chart}
            progress={profiles.store}
            engine={learn.engine}
            pro={player.prefs.pro}
            theme={theme}
            countAnimation={player.prefs.countInAnimation}
            prepare={learn.prepare}
            releaseCanvas={learn.releaseCanvas}
            onClose={() => {
              learn.restoreSong();
              setLearning(null);
              profiles.refresh();
            }}
          />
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
