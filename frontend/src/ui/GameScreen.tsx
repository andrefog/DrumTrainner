import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { barsToSeconds } from "../train/passage";
import { togglePiece } from "../train/pieces";
import { KIT_PROFILES, detectKitProfile, enableExtraPiece, initialPieces, type KitProfileId } from "../input/kitProfile";
import { useStagePane } from "../layout/useStagePane";
import type { CountCharacterId } from "./countIn/cast";
import { CountInOverlay } from "./countIn/CountInOverlay";
import type { PieceColors } from "../pieces/colors";
import { LANE_ORDER, foldOpenHihat, piecesInScore, visibleLanes } from "../render/laneLayout";
import { scoreById } from "../score/catalog";
import { overlayAnchor, type LaneLayoutMode, type NoteStyle, type SheetFormPref } from "../prefs/uiPrefs";
import type { ThemeId } from "../theme/themes";
import type { PieceId, VisualMode } from "../types/score";
import { useMascotMood } from "./mascot/useMascotMood";
import { pickPlayMascot } from "./mascot/mood";
import { bandIconTheme } from "./trackIcon";
import { MixerPanel } from "./MixerPanel";
import { MixerPopover } from "./MixerPopover";
import { NoteStyleSwitch } from "./NoteStyleSwitch";
import { PieceFooter } from "./PieceFooter";
import { PlayOverlay } from "./PlayOverlay";
import { PlayTopBar } from "./PlayTopBar";
import { SheetView } from "./SheetView";
import type { Trainer } from "./useTrainer";

export function GameScreen({
  trainer,
  pro,
  laneLayout,
  noteStyle,
  onNoteStyle,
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
  onNoteStyle: (style: NoteStyle) => void;
  sheetForm: SheetFormPref;
  colors: PieceColors;
  covered: boolean;
  onMenu: () => void;
  onLearn: () => void;
  /** Compact learn entry. Null hides it; the menu still has the item. */
  learnLabel: string | null;
  theme: ThemeId;
  countAnimation: boolean;
  character: CountCharacterId;
  accessory: "hat" | null;
  onProfile: (profile: KitProfileId) => void;
  onSheetForm: (form: SheetFormPref) => void;
  onMetronome: (on: boolean) => void;
  onGuide: (on: boolean) => void;
  onMode: (mode: VisualMode) => void;
}) {
  const { engine, hud, gameRef, upperRef, activePieces, applyPieces, commitPieces, adoptPieces, enableAllPieces, pieceHeld } = trainer;
  const stage = useStagePane();
  const [bars, setBars] = useState<{ start: number; end: number } | null>(null);
  const seenDevice = useRef("");
  const highwayMode = useRef<VisualMode>(trainer.mode === "staff" ? "rockband" : trainer.mode);
  const songKey = trainer.chart ? `${trainer.chart.artist ?? ""}|${trainer.chart.title}` : trainer.presetId;
  const [sessionMascot, setSessionMascot] = useState(() => ({ key: songKey, id: pickPlayMascot() }));
  if (sessionMascot.key !== songKey) setSessionMascot({ key: songKey, id: pickPlayMascot() });
  const mood = useMascotMood(songKey, hud.perfect + hud.good, hud.miss);
  const device = hud.midiDevices.find((item) => item.id === hud.midiSelectedId) ?? null;
  const profileId: KitProfileId | null = device ? detectKitProfile(device) : null;

  useEffect(() => {
    engine.setNoteStyle(noteStyle);
  }, [engine, noteStyle]);

  const skyRef = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    engine.setStageTheme(theme);
    const sky = skyRef.current;
    if (theme !== "infantil" || !sky) {
      engine.render.detachSky();
      return;
    }
    engine.render.attachSky(sky);
    return () => engine.render.detachSky();
  }, [engine, theme]);

  useEffect(() => {
    onProfile(profileId ?? "generic");
  }, [onProfile, profileId]);

  useEffect(() => {
    engine.setPieceListener((piece) => {
      if (!profileId || pieceHeld(piece)) return;
      const next = enableExtraPiece(activePieces, KIT_PROFILES[profileId], piece);
      if (next) applyPieces(next);
    });
    return () => engine.setPieceListener(null);
  }, [engine, profileId, activePieces, applyPieces, pieceHeld]);

  useEffect(() => {
    if (!device || device.id === seenDevice.current) return;
    seenDevice.current = device.id;
    if (!profileId) return;
    adoptPieces(initialPieces(KIT_PROFILES[profileId]));
  }, [device, profileId, adoptPieces]);

  const kitPieces = KIT_PROFILES[profileId ?? "generic"].pieces;
  const songNotes = engine.loop.score?.notes;
  const lanes = useMemo(
    () => visibleLanes({ mode: laneLayout, songPieces: piecesInScore(songNotes ?? []), kitPieces }),
    [laneLayout, songNotes, kitPieces],
  );
  useLayoutEffect(() => {
    engine.setLanes(foldOpenHihat(lanes));
    engine.setPieceColors(colors);
  }, [engine, lanes, colors]);

  const anchor = overlayAnchor(trainer.mode, "right");
  const title = songTitle(trainer);
  const hasAudio = trainer.stemsReady;
  const songBpm = trainer.chart?.tempo[0]?.bpm ?? scoreById(trainer.presetId)?.bpm ?? trainer.bpm;
  const visible = trainer.mode === "staff" ? "sheet" : stage.pane;
  const scoreOpen = visible !== "highway";
  const beats = engine.loop.score?.timeSignature[0] ?? 4;
  const separating = trainer.separatePhase === "download" || trainer.separatePhase === "separate";

  function applyMode(id: VisualMode) {
    if (trainer.mode !== "staff") highwayMode.current = trainer.mode;
    trainer.setMode(id);
    engine.setMode(id);
    onMode(id);
  }

  function toggleScore() {
    if (trainer.mode === "staff") {
      applyMode(highwayMode.current);
      if (stage.pane !== "highway") stage.toggle();
      return;
    }
    stage.toggle();
  }

  function onBars(start: number, end: number) {
    setBars({ start, end });
    const span = barsToSeconds(start, end, hasAudio ? songBpm : trainer.bpm, beats);
    trainer.applyLoop({ aSec: span.aSec, bSec: span.bSec, enabled: trainer.loop.enabled });
    trainer.setLoopError("");
  }

  return (
    <div
      className={`play-shell${covered ? " is-covered" : ""}`}
      data-view={trainer.mode}
      data-separate={trainer.separatePhase}
      data-separate-detail={trainer.separateDetail}
      data-separate-backend={trainer.desk.backend}
      data-separate-hint={trainer.separateHint}
      data-audio-error={trainer.audioError}
      inert={covered ? true : undefined}
    >
      <PlayTopBar
        title={title}
        canEdit={Boolean(trainer.chart)}
        learnLabel={learnLabel}
        playing={hud.playing}
        countIn={Boolean(hud.countIn)}
        loop={trainer.loop}
        loopError={trainer.loopError}
        songBpm={songBpm}
        rate={trainer.speed}
        freeBpm={trainer.bpm}
        hasAudio={hasAudio}
        metronome={trainer.metronome}
        mode={trainer.mode}
        scoreOpen={scoreOpen}
        scoreLabel={scoreOpen ? "Ocultar partitura" : "Mostrar partitura"}
        onMenu={onMenu}
        onEdit={trainer.openEditor}
        onLearn={onLearn}
        onPlay={() => void trainer.onPlay()}
        onStop={() => engine.stopReset()}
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
        onMode={applyMode}
        onToggleScore={toggleScore}
        mixer={
          <MixerPopover
            rows={trainer.mixRows}
            mix={trainer.trackMix}
            guide={trainer.guide}
            notice={trainer.guideNotice}
            progress={separating ? trainer.separateDetail : ""}
            blocked={trainer.separateBlocked || trainer.separateHint}
            iconTheme={bandIconTheme(theme)}
            onMute={trainer.toggleTrackMute}
            onSolo={trainer.toggleTrackSolo}
            onGuide={onGuide}
            onSeparate={trainer.canSeparate ? () => void trainer.separateSong() : undefined}
          >
            <MixerPanel
              difficulties={trainer.difficulties}
              difficulty={trainer.importer.difficulty}
              tracks={trainer.chartTracks}
              track={trainer.chartTrack}
              listenMode={trainer.listenMode}
              listenOptions={trainer.listenOptions}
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
              onSeparate={() => void trainer.separateSong()}
              onLoad={(file) => void trainer.loadBacking(file)}
              onShift={trainer.shiftOffset}
              onOffset={(ms) => trainer.noteOffset(ms)}
              onTest={() => void trainer.testAudio()}
            />
          </MixerPopover>
        }
      />
      <div className="stage-split" data-pane={visible} data-axis={stage.axis} data-screen="play">
        {theme === "infantil" ? <canvas ref={skyRef} className="stage-sky" aria-hidden="true" /> : null}
        <section
          className={`highway-pane${trainer.mode === "staff" ? " is-sheet" : ""}`}
          data-highway={trainer.mode}
          data-extras={trainer.mode === "melodics" && extraPieces(lanes).length > 0 ? "1" : "0"}
          aria-label="Pista"
        >
          {trainer.mode === "melodics" ? (
            <LaneRail lanes={lanes} hud={hud} colors={colors} activePieces={activePieces} onToggle={(id) => commitPieces(togglePiece(activePieces, id))} onEnableAll={enableAllPieces} />
          ) : null}
          <canvas ref={gameRef} className="game-canvas" />
          <canvas ref={upperRef} className="upper-canvas" hidden />
          {trainer.mode === "melodics" && (trainer.separatePhase === "download" || trainer.separatePhase === "separate") ? (
            <p className="sep-pill lane-sep" role="status" data-screen="separate-progress">{trainer.separateDetail || "Separando a bateria…"}</p>
          ) : null}
          {visible !== "sheet" ? <NoteStyleSwitch noteStyle={noteStyle} theme={theme} onChange={onNoteStyle} /> : null}
          <PlayOverlay
            hud={hud}
            pro={pro}
            anchor={anchor}
            theme={theme}
            mascot={theme === "infantil" && trainer.mode === "rockband" && !hud.countIn ? sessionMascot.id : null}
            expression={mood.expression}
            meter={mood.meter}
          />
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
            enabledPieces={activePieces}
            onForm={onSheetForm}
            onSelect={onBars}
            collapseLabel={scoreOpen ? "Ocultar partitura" : "Mostrar partitura"}
            onCollapse={toggleScore}
          />
        </section>
      </div>

      {trainer.mode === "melodics" ? null : (
        <div className="dock-anchor">
          {trainer.separatePhase === "download" || trainer.separatePhase === "separate" ? (
            <p className="sep-pill" role="status" data-screen="separate-progress">{trainer.separateDetail || "Separando a bateria…"}</p>
          ) : null}
          <PieceFooter
            hud={hud}
            colors={colors}
            activePieces={activePieces}
            onToggle={(id) => commitPieces(togglePiece(activePieces, id))}
            onEnableAll={enableAllPieces}
          />
        </div>
      )}
    </div>
  );
}

/** Dock pieces that are not a 2D lane. They stay tappable above the lanes. */
function extraPieces(lanes: readonly PieceId[]): PieceId[] {
  const shown = new Set(foldOpenHihat(lanes));
  shown.add("hihat_open");
  shown.add("hihat_pedal");
  return LANE_ORDER.filter((id) => !shown.has(id));
}

function LaneRail({
  lanes,
  hud,
  colors,
  activePieces,
  onToggle,
  onEnableAll,
}: {
  lanes: readonly PieceId[];
  hud: Trainer["hud"];
  colors: PieceColors;
  activePieces: readonly PieceId[];
  onToggle: (id: PieceId) => void;
  onEnableAll: () => void;
}) {
  const column = foldOpenHihat(lanes.length > 0 ? lanes : LANE_ORDER);
  const extras = lanes.length > 0 ? extraPieces(lanes) : [];
  return (
    <>
      {extras.length > 0 ? (
        <PieceFooter
          hud={hud}
          colors={colors}
          activePieces={activePieces}
          slots={extras}
          orientation="row"
          showEye={false}
          className="lane-rail-extra"
          onToggle={onToggle}
          onEnableAll={onEnableAll}
        />
      ) : null}
      <div className="lane-rail" data-lanes={column.length}>
        <PieceFooter
          hud={hud}
          colors={colors}
          activePieces={activePieces}
          slots={column}
          orientation="column"
          showEye
          onToggle={onToggle}
          onEnableAll={onEnableAll}
        />
      </div>
    </>
  );
}

function songTitle(trainer: Trainer): string {
  const { chart, presetId } = trainer;
  if (chart) return chart.artist ? `${chart.artist} — ${chart.title}` : chart.title;
  return scoreById(presetId)?.title ?? "Treino livre";
}
