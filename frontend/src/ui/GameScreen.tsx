import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType } from "react";
import { barsToSeconds } from "../train/passage";
import { KIT_PROFILES, detectKitProfile, enableExtraPiece, initialPieces, type KitProfileId } from "../input/kitProfile";
import { hintForPiece } from "../input/bindings";
import { sheetToggleLabel } from "../layout/stagePane";
import { useStagePane } from "../layout/useStagePane";
import type { ThemeId } from "../theme/themes";
import type { CountCharacterId } from "./countIn/cast";
import { CountInOverlay } from "./countIn/CountInOverlay";
import type { PieceColors } from "../pieces/colors";
import { piecesInScore, visibleLanes } from "../render/laneLayout";
import { scoreById } from "../score/catalog";
import { overlayAnchor, type LaneLayoutMode, type NoteStyle, type SheetFormPref } from "../prefs/uiPrefs";
import type { PieceId, VisualMode } from "../types/score";
import { KitPanel } from "./KitPanel";
import { MixerPanel } from "./MixerPanel";
import { PencilIcon, HighwayIcon, LanesIcon, MenuIcon, MixIcon, PauseIcon, PlayIcon, StaffIcon, StopIcon } from "./toolIcons";
import { NoteIcon } from "./transportIcons";
import { TrackList } from "./TrackList";
import { KidRoundButton } from "./kid/KidWidgets";
import { PieceFooter } from "./PieceFooter";
import { PlayOverlay } from "./PlayOverlay";
import { SheetView } from "./SheetView";
import { TransportBar } from "./TransportBar";
import type { Trainer } from "./useTrainer";

const MODES: { id: VisualMode; label: string; Icon: ComponentType }[] = [
  { id: "rockband", label: "Pista", Icon: HighwayIcon },
  { id: "melodics", label: "Faixas", Icon: LanesIcon },
  { id: "staff", label: "Partitura", Icon: StaffIcon },
];

export function GameScreen({
  trainer,
  pro,
  laneLayout,
  noteStyle,
  sheetForm,
  colors,
  covered,
  onMenu,
  onLearn,
  learnLabel,
  theme,
  countAnimation,
  character,
  accessory,
  onSettings,
  onHelp,
  onProfile,
  onSheetForm,
  onMetronome,
  onGuide,
  onMode,
}: {
  trainer: Trainer;
  pro: boolean;
  laneLayout: LaneLayoutMode;
  noteStyle: NoteStyle;
  sheetForm: SheetFormPref;
  colors: PieceColors;
  covered: boolean;
  onMenu: () => void;
  onLearn: () => void;
  /** Big play-screen entry. Null hides it; the drawer still has the item. */
  learnLabel: string | null;
  theme: ThemeId;
  countAnimation: boolean;
  character: CountCharacterId;
  accessory: "hat" | null;
  onSettings: () => void;
  onHelp: () => void;
  onProfile: (profile: KitProfileId) => void;
  onSheetForm: (form: SheetFormPref) => void;
  onMetronome: (on: boolean) => void;
  onGuide: (on: boolean) => void;
  onMode: (mode: VisualMode) => void;
}) {
  const { engine, hud, gameRef, upperRef, activePieces, applyPieces } = trainer;
  const stage = useStagePane();
  const [tool, setTool] = useState<"mix" | "kit" | null>(null);
  const [tracksOpen, setTracksOpen] = useState(false);
  const trackAnchor = useRef<HTMLDivElement>(null);
  const [bars, setBars] = useState<{ start: number; end: number } | null>(null);
  const seenDevice = useRef("");
  const device = hud.midiDevices.find((item) => item.id === hud.midiSelectedId) ?? null;
  const profileId: KitProfileId | null = device ? detectKitProfile(device) : null;
  const showMixer = Boolean(trainer.chart) && trainer.presetId === "";
  const openTool = tool === "mix" && !showMixer ? null : tool;
  const book = engine.input.bindings.book;
  const hints = useMemo(() => {
    const next: Partial<Record<PieceId, string>> = {};
    for (const id of activePieces) next[id] = hintForPiece(book, id, engine.input.lastKind);
    return next;
  }, [activePieces, book, engine.input.lastKind]);

  useEffect(() => {
    engine.setNoteStyle(noteStyle);
  }, [engine, noteStyle]);

  useEffect(() => {
    if (!tracksOpen) return;
    function onPointer(event: PointerEvent) {
      if (!trackAnchor.current?.contains(event.target as Node)) setTracksOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setTracksOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [tracksOpen]);

  useEffect(() => {
    onProfile(profileId ?? "generic");
  }, [onProfile, profileId]);

  useEffect(() => {
    engine.setPieceListener((piece) => {
      if (!profileId) return;
      const next = enableExtraPiece(activePieces, KIT_PROFILES[profileId], piece);
      if (next) applyPieces(next);
    });
    return () => engine.setPieceListener(null);
  }, [engine, profileId, activePieces, applyPieces]);

  useEffect(() => {
    if (!device || device.id === seenDevice.current) return;
    seenDevice.current = device.id;
    if (!profileId) return;
    applyPieces(initialPieces(KIT_PROFILES[profileId]));
  }, [device, profileId, applyPieces]);

  const kitPieces = KIT_PROFILES[profileId ?? "generic"].pieces;
  const songNotes = engine.loop.score?.notes;
  const lanes = useMemo(
    () => visibleLanes({ mode: laneLayout, songPieces: piecesInScore(songNotes ?? []), kitPieces, enabled: activePieces }),
    [laneLayout, songNotes, kitPieces, activePieces],
  );
  useLayoutEffect(() => {
    engine.setLanes(lanes);
    engine.setPieceColors(colors);
  }, [engine, lanes, colors]);

  const anchor = overlayAnchor(trainer.mode, "right");
  const title = songTitle(trainer);
  const playing = hud.playing;
  const hasAudio = trainer.stemsReady;
  const baseBpm = trainer.chart?.tempo[0]?.bpm ?? trainer.bpm;
  const visible = trainer.mode === "staff" ? "sheet" : stage.pane;
  const beats = engine.loop.score?.timeSignature[0] ?? 4;

  function onBars(start: number, end: number) {
    setBars({ start, end });
    const span = barsToSeconds(start, end, hasAudio ? baseBpm : trainer.bpm, beats);
    trainer.applyLoop({ aSec: span.aSec, bSec: span.bSec, enabled: trainer.loop.enabled });
    trainer.setLoopError("");
  }

  return (
    <div
      className={`play-shell${covered ? " is-covered" : ""}`}
      data-separate={trainer.separatePhase}
      data-separate-detail={trainer.separateDetail}
      data-separate-backend={trainer.desk.backend}
      data-separate-hint={trainer.separateHint}
      data-audio-error={trainer.audioError}
      inert={covered ? true : undefined}
    >
      <header className="play-top">
        <button type="button" className="round-btn" data-tone="blue" aria-label="Menu" title="Menu" onClick={onMenu}>
          <MenuIcon />
        </button>
        {theme === "infantil" ? (
          <KidRoundButton tone="green" aria-label="Configurações" title="Configurações" onClick={onSettings}>
            <GearIcon />
          </KidRoundButton>
        ) : null}
        {learnLabel ? (
          <button type="button" className="learn-entry is-kid" onClick={onLearn}>
            {learnLabel}
          </button>
        ) : null}
        <button
          type="button"
          className="round-btn play-btn"
          data-tone="red"
          aria-label={hud.countIn ? "Contagem" : playing ? "Pausar" : "Tocar"}
          title={hud.countIn ? "Contagem" : playing ? "Pausar" : "Tocar"}
          onClick={() => void trainer.onPlay()}
        >
          {playing && !hud.countIn ? <PauseIcon /> : <PlayIcon />}
        </button>
        <button type="button" className="round-btn" data-tone="orange" aria-label="Parar" title="Parar" onClick={() => engine.stopReset()}>
          <StopIcon />
        </button>
        {theme === "infantil" ? (
          <KidRoundButton tone="purple" aria-label="Ajuda" title="Ajuda" onClick={onHelp}>
            ?
          </KidRoundButton>
        ) : null}
        <h1 className="song-title" title={title}>
          <span className="song-name">{title}</span>
          {trainer.chart ? (
            <button type="button" className="pencil" aria-label="Editar chart" title="Editar chart" onClick={trainer.openEditor}>
              <PencilIcon />
            </button>
          ) : null}
        </h1>
        <div className="play-tools">
        <div className="track-anchor" ref={trackAnchor}>
          <TransportBar
            loop={trainer.loop}
            loopError={trainer.loopError}
            baseBpm={baseBpm}
            freeBpm={trainer.bpm}
            rate={trainer.speed}
            hasAudio={hasAudio}
            metronome={trainer.metronome}
            guide={trainer.guide}
            showTracks={trainer.showTracks}
            tracksOpen={tracksOpen}
            onLoop={(marks, error) => {
              trainer.applyLoop(marks);
              trainer.setLoopError(error);
            }}
            onTempo={(bpm, rate) => {
              if (hasAudio) {
                trainer.setSpeed(rate);
                void engine.setPlaybackRate(rate);
              } else {
                trainer.setBpm(bpm);
                engine.clock.setBpm(bpm);
              }
            }}
            onMetronome={onMetronome}
            onGuide={onGuide}
            onTracks={() => setTracksOpen((open) => !open)}
          />
          {tracksOpen && trainer.showTracks ? (
            <div className="track-pop" role="dialog" aria-label="Faixas">
              <TrackList
                rows={trainer.mixRows}
                mix={trainer.trackMix}
                notice={trainer.guideNotice}
                progress={trainer.separatePhase === "download" || trainer.separatePhase === "separate" ? trainer.separateDetail : ""}
                blocked={trainer.separateBlocked || trainer.separateHint}
                onMute={trainer.toggleTrackMute}
                onSolo={trainer.toggleTrackSolo}
                onSeparate={trainer.canSeparate ? () => void trainer.separateSong() : undefined}
              />
            </div>
          ) : null}
        </div>
        <button
          type="button"
          className={`round-btn${stage.pane !== "highway" ? " is-on" : ""}`}
          aria-label={sheetToggleLabel(stage.pane)}
          title={sheetToggleLabel(stage.pane)}
          aria-pressed={stage.pane !== "highway"}
          onClick={stage.toggle}
        >
          <NoteIcon />
        </button>
        <div className="mode-switch" role="group" aria-label="Modo visual">
          {MODES.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              className={`round-btn${trainer.mode === id ? " is-on" : ""}`}
              aria-label={label}
              aria-pressed={trainer.mode === id}
              title={label}
              onClick={() => {
                trainer.setMode(id);
                engine.setMode(id);
                onMode(id);
              }}
            >
              <Icon />
            </button>
          ))}
        </div>
        </div>
      </header>
      {trainer.separatePhase === "download" || trainer.separatePhase === "separate" ? (
        <p className="sep-pill" role="status" data-screen="separate-progress">{trainer.separateDetail || "Separando a bateria…"}</p>
      ) : null}

      <div className="stage-split" data-pane={visible} data-axis={stage.axis} data-screen="play">
        <section className={`highway-pane${trainer.mode === "staff" ? " is-sheet" : ""}`} aria-label="Pista">
          <canvas ref={gameRef} className="game-canvas" />
          <canvas ref={upperRef} className="upper-canvas" hidden />
          <PlayOverlay hud={hud} pro={pro} anchor={anchor} />
          {hud.countIn ? (
            <CountInOverlay
              view={hud.countIn}
              clock={engine.clock}
              character={character}
              animate={countAnimation}
              accessory={accessory}
            />
          ) : null}
        </section>
        <section className="sheet-pane" aria-label="Partitura">
          <SheetView
            score={engine.loop.score}
            form={sheetForm}
            colored={trainer.coloredNotes}
            colors={colors}
            looping={!engine.loop.once}
            clock={engine.clock}
            selection={bars}
            onForm={onSheetForm}
            onSelect={onBars}
          />
        </section>
        <div className="tool-dock is-open" data-edge="right">
          {showMixer ? (
            <button type="button" className={`round-btn${openTool ==="mix" ? " is-on" : ""}`} aria-label="Mixer" title="Mixer" aria-pressed={openTool ==="mix"} onClick={() => setTool((current) => (current === "mix" ? null : "mix"))}>
              <MixIcon />
            </button>
          ) : null}
          <button type="button" className={`round-btn${openTool ==="kit" ? " is-on" : ""}`} aria-label="Kit" aria-pressed={openTool ==="kit"} onClick={() => setTool((current) => (current === "kit" ? null : "kit"))}>
            Kit
          </button>
        </div>
        {openTool ? (
          <div className="drawer" data-edge="right" role="dialog" aria-label={openTool ==="mix" ? "Mixer" : "Kit"}>
            <button type="button" className="drawer-close" aria-label="Fechar" onClick={() => setTool(null)}>×</button>
            {openTool ==="mix" ? (
              <MixerPanel
                difficulties={trainer.difficulties}
                difficulty={trainer.importer.difficulty}
                tracks={trainer.chartTracks}
                track={trainer.chartTrack}
                listenMode={trainer.listenMode}
                listenOptions={trainer.listenOptions}
                rows={trainer.mixRows}
                mix={trainer.trackMix}
                guideNotice={trainer.guideNotice}
                separatePhase={trainer.separatePhase}
                separateDetail={trainer.separateDetail}
                separateHint={trainer.separateHint}
                separateBlocked={trainer.separateBlocked}
                canSeparate={trainer.canSeparate}
                backingName={trainer.backingName}
                audioOn={hasAudio}
                offsetMs={trainer.chart?.offsetMs ?? trainer.desk.offsetMs}
                note={trainer.syncNote}
                error={trainer.audioError}
                onDifficulty={trainer.chooseDifficulty}
                onTrack={trainer.chooseTrack}
                onListen={trainer.chooseListen}
                onMute={trainer.toggleTrackMute}
                onSolo={trainer.toggleTrackSolo}
                onSeparate={() => void trainer.separateSong()}
                onLoad={(file) => void trainer.loadBacking(file)}
                onShift={trainer.shiftOffset}
                onOffset={(ms) => trainer.noteOffset(ms)}
                onTest={() => void trainer.testAudio()}
              />
            ) : (
              <KitPanel active={activePieces} warning={trainer.kitWarning} onChange={applyPieces} onDismiss={() => trainer.setKitWarning(false)} />
            )}
          </div>
        ) : null}
      </div>

      <PieceFooter hud={hud} lanes={lanes} colors={colors} activePieces={activePieces} hints={hints} onHit={(id) => engine.input.emit(id, 110)} />
    </div>
  );
}

function songTitle(trainer: Trainer): string {
  const { chart, presetId } = trainer;
  if (chart) return chart.artist ? `${chart.artist} — ${chart.title}` : chart.title;
  return scoreById(presetId)?.title ?? "Treino livre";
}

function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M12 3 v3 M12 18 v3 M3 12 h3 M18 12 h3 M5.6 5.6 l2 2 M16.4 16.4 l2 2 M18.4 5.6 l-2 2 M7.6 16.4 l-2 2" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}
