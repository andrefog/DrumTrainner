import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType } from "react";
import { bandMenuLabel, withBand, withDrums, withDrumsPercent, withFullMix } from "../audio/mixRouting";
import { START_MODES, type StartMode } from "../audio/leadIn";
import { formatOffsetMs } from "../audio/sync";
import { KIT_PROFILES, detectKitProfile, enableExtraPiece, initialPieces, type KitProfileId } from "../input/kitProfile";
import type { PieceColors } from "../pieces/colors";
import { piecesInScore, visibleLanes } from "../render/laneLayout";
import { midiStatusLabel } from "../input/midiMap";
import { PRESETS } from "../score/presets";
import { withMark, toggleLoop } from "../train/loop";
import { matchingPreset, piecesForPreset, togglePiece } from "../train/pieces";
import type { PieceId, VisualMode } from "../types/score";

import { overlayAnchor, type DockEdge, type NoteStyle } from "../prefs/uiPrefs";
import { BandMenu } from "./BandMenu";
import { MidiPanel } from "./MidiPanel";
import { PieceFooter } from "./PieceFooter";
import { PlayOverlay } from "./PlayOverlay";
import { SheetView } from "./SheetView";
import { SyncStrip } from "./SyncStrip";
import { TrainingBar } from "./TrainingBar";
import {
  HighwayIcon,
  LanesIcon,
  MenuIcon,
  MidiIcon,
  MixIcon,
  PauseIcon,
  PlayIcon,
  SoundIcon,
  StaffIcon,
  StopIcon,
  SyncIcon,
  TrainIcon,
} from "./toolIcons";
import type { Trainer } from "./useTrainer";
import type { useUiPrefs } from "./useUiPrefs";

type Prefs = ReturnType<typeof useUiPrefs>;
type ToolId = "mix" | "train" | "sync" | "sound" | "midi";

const TOOLS: { id: ToolId; label: string; Icon: ComponentType }[] = [
  { id: "mix", label: "Mixer", Icon: MixIcon },
  { id: "train", label: "Treino", Icon: TrainIcon },
  { id: "sync", label: "Sincronizar", Icon: SyncIcon },
  { id: "sound", label: "Som", Icon: SoundIcon },
  { id: "midi", label: "MIDI", Icon: MidiIcon },
];

const MODES: { id: VisualMode; label: string; Icon: ComponentType }[] = [
  { id: "rockband", label: "Pista", Icon: HighwayIcon },
  { id: "melodics", label: "Faixas", Icon: LanesIcon },
  { id: "staff", label: "Partitura", Icon: StaffIcon },
];

const EDGES: { id: DockEdge; label: string }[] = [
  { id: "top", label: "Cima" },
  { id: "bottom", label: "Baixo" },
  { id: "left", label: "Esquerda" },
  { id: "right", label: "Direita" },
];

const STYLES: { id: NoteStyle; label: string }[] = [
  { id: "instruments", label: "Instrumentos" },
  { id: "shapes", label: "Formas" },
  { id: "notation", label: "Notação" },
];

export function GameScreen({
  trainer,
  prefs,
  colors,
  covered,
  onLibrary,
  onProfile,
  onColor,
  onResetColors,
}: {
  trainer: Trainer;
  prefs: Prefs;
  colors: PieceColors;
  covered: boolean;
  onLibrary: () => void;
  onProfile: (profile: KitProfileId) => void;
  onColor: (piece: PieceId, hex: string) => void;
  onResetColors: () => void;
}) {
  const { engine, hud, gameRef, upperRef, activePieces, applyPieces } = trainer;
  const [tool, setTool] = useState<ToolId | null>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const seenDevice = useRef("");
  const device = hud.midiDevices.find((item) => item.id === hud.midiSelectedId) ?? null;
  const profileId: KitProfileId | null = device ? detectKitProfile(device) : null;

  useEffect(() => {
    engine.setNoteStyle(prefs.noteStyle);
  }, [engine, prefs.noteStyle]);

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

  useEffect(() => {
    const dock = dockRef.current;
    if (!dock) return;
    let timer = 0;
    const show = () => dock.classList.add("is-awake");
    const hide = () => dock.classList.remove("is-awake");
    const poke = () => {
      show();
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!dock.matches(":hover")) hide();
      }, 1600);
    };
    dock.addEventListener("pointerenter", show);
    dock.addEventListener("pointerleave", hide);
    dock.addEventListener("pointerdown", poke);
    return () => {
      dock.removeEventListener("pointerenter", show);
      dock.removeEventListener("pointerleave", hide);
      dock.removeEventListener("pointerdown", poke);
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!tool) return;
    function onPointer(event: PointerEvent) {
      const target = event.target as Node;
      if (dockRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setTool(null);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setTool(null);
    }
    window.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [tool]);

  const kitPieces = KIT_PROFILES[profileId ?? "generic"].pieces;
  const songNotes = engine.loop.score?.notes;
  const lanes = useMemo(
    () =>
      visibleLanes({
        mode: prefs.laneLayout,
        songPieces: piecesInScore(songNotes ?? []),
        kitPieces,
        enabled: activePieces,
      }),
    [prefs.laneLayout, songNotes, kitPieces, activePieces],
  );
  useLayoutEffect(() => {
    engine.setLanes(lanes);
    engine.setPieceColors(colors);
  }, [engine, lanes, colors]);

  const anchor = overlayAnchor(trainer.mode, prefs.dock);
  const title = songTitle(trainer);
  const playing = hud.playing;

  return (
    <div className={`play-shell${covered ? " is-covered" : ""}`} inert={covered ? true : undefined}>
      <header className="play-top">
        <button
          type="button"
          className="round-btn"
          aria-label="Biblioteca"
          title="Biblioteca"
          onClick={() => {
            setTool(null);
            onLibrary();
          }}
        >
          <MenuIcon />
        </button>
        <button
          type="button"
          className="round-btn play-btn"
          aria-label={hud.countInBeat ? "Contagem" : playing ? "Pausar" : "Tocar"}
          title={hud.countInBeat ? "Contagem" : playing ? "Pausar" : "Tocar"}
          onClick={() => void trainer.onPlay()}
        >
          {playing && !hud.countInBeat ? <PauseIcon /> : <PlayIcon />}
        </button>
        <button type="button" className="round-btn" aria-label="Parar e zerar" title="Parar e zerar" onClick={() => engine.stopReset()}>
          <StopIcon />
        </button>
        <h1 className="song-title" title={title}>
          {title}
        </h1>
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
              }}
            >
              <Icon />
            </button>
          ))}
        </div>
      </header>

      <div className={`stage is-rail-${anchor}${trainer.mode === "staff" ? " is-sheet" : ""}`}>
        <canvas ref={gameRef} className="game-canvas" />
        <canvas ref={upperRef} className="upper-canvas" hidden />
        {trainer.mode === "staff" ? (
          <SheetView
            score={engine.loop.score}
            form={prefs.sheetForm}
            colored={trainer.coloredNotes}
            colors={colors}
            looping={!engine.loop.once}
            clock={engine.clock}
            onForm={prefs.setSheetForm}
          />
        ) : null}
        <PlayOverlay hud={hud} pro={prefs.pro} anchor={anchor} />
        {hud.countInBeat != null && (
          <div className="count-in" aria-live="polite">
            {[1, 2, 3, 4].map((beat) => (
              <span key={beat} className={beat === hud.countInBeat ? "on" : beat < (hud.countInBeat ?? 0) ? "done" : ""}>
                {beat}
              </span>
            ))}
          </div>
        )}
        <div
          ref={dockRef}
          className={`tool-dock${playing ? " is-playing" : ""}${tool ? " is-open" : ""}`}
          data-edge={prefs.dock}
          data-dock=""
        >
          {TOOLS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              className={`round-btn${tool === id ? " is-on" : ""}`}
              data-tool={id}
              aria-label={label}
              aria-pressed={tool === id}
              title={label}
              onClick={() => setTool((current) => (current === id ? null : id))}
            >
              <Icon />
            </button>
          ))}
        </div>
        {tool ? (
          <div ref={panelRef} className="drawer" data-edge={prefs.dock} data-drawer={tool} role="dialog" aria-label={TOOLS.find((item) => item.id === tool)?.label}>
            <button type="button" className="drawer-close" aria-label="Fechar" onClick={() => setTool(null)}>
              ×
            </button>
            {tool === "mix" ? <MixerDrawer trainer={trainer} /> : null}
            {tool === "train" ? <TrainDrawer trainer={trainer} onMidi={() => setTool("midi")} /> : null}
            {tool === "sync" ? <SyncDrawer trainer={trainer} /> : null}
            {tool === "sound" ? <SoundDrawer trainer={trainer} prefs={prefs} /> : null}
            {tool === "midi" ? (
              <MidiPanel
                statusLabel={midiStatusLabel(hud.midiStatus)}
                devices={hud.midiDevices}
                selectedId={hud.midiSelectedId}
                hitText={hud.midiHitText}
                hitNonce={hud.midiHitNonce}
                learnPiece={hud.learnPiece}
                notes={hud.midiNotes}
                profileId={profileId}
                colors={colors}
                activePieces={activePieces}
                onColor={onColor}
                onResetColors={onResetColors}
                onSelect={(id) => engine.input.selectDevice(id)}
                onArm={(piece) => engine.input.armLearn(piece)}
                onReset={() => engine.input.resetPadMap()}
              />
            ) : null}
          </div>
        ) : null}
      </div>

      <PieceFooter
        hud={hud}
        lanes={lanes}
        colors={colors}
        activePieces={trainer.activePieces}
        pro={prefs.pro}
        onHit={(id) => engine.input.emit(id, 110)}
      />
    </div>
  );
}

function songTitle(trainer: Trainer): string {
  const { chart, presetId } = trainer;
  if (chart) return chart.artist ? `${chart.artist} — ${chart.title}` : chart.title;
  return PRESETS[presetId]?.title ?? "Treino livre";
}

function MixerDrawer({ trainer }: { trainer: Trainer }) {
  const { route, choices, separated, fullMixReady, stemsReady, hasDrums, audioError, bandOpen } = trainer;
  return (
    <div className="drawer-body" aria-label="Mixer de faixas">
      <h2>Mixer</h2>
      {audioError ? (
        <p className="transcription-note" role="alert">
          {audioError}
        </p>
      ) : (
        <p className="drawer-hint">
          {route.fullMix
            ? "Mix completo."
            : separated
              ? "Faixas separadas. A bateria começa desligada."
              : stemsReady
                ? "Áudio do chart no relógio."
                : "Abra a biblioteca para carregar um áudio."}
        </p>
      )}
      {separated && fullMixReady ? (
        <label className="touch-check">
          <input type="checkbox" checked={route.fullMix} onChange={(event) => trainer.updateRoute((current) => withFullMix(current, event.target.checked))} />
          Mix completo
        </label>
      ) : null}
      {choices.length > 0 ? (
        <BandMenu
          label={bandMenuLabel(route, choices)}
          choices={choices}
          route={route}
          open={bandOpen}
          disabled={!stemsReady || route.fullMix || choices.length === 0}
          onToggleOpen={() => trainer.setBandOpen((open) => !open)}
          onClose={() => trainer.setBandOpen(false)}
          onCheck={(id, on) => trainer.updateRoute((current) => withBand(current, id, on))}
        />
      ) : null}
      {hasDrums ? (
        <label className="touch-check">
          <input
            type="checkbox"
            checked={route.drumsOn}
            disabled={route.fullMix}
            onChange={(event) => trainer.updateRoute((current) => withDrums(current, event.target.checked))}
          />
          Bateria
        </label>
      ) : null}
      {hasDrums && route.drumsOn && !route.fullMix ? (
        <label className="slider-row">
          Volume da bateria
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(route.drumsVolume * 100)}
            onChange={(event) => trainer.updateRoute((current) => withDrumsPercent(current, Number(event.target.value)))}
          />
          <span className="val">{Math.round(route.drumsVolume * 100)}</span>
        </label>
      ) : null}
    </div>
  );
}

function TrainDrawer({ trainer, onMidi }: { trainer: Trainer; onMidi: () => void }) {
  const { hud, loop, speed, countIn, countInOnLoop, loopError, activePieces, piecesOpen } = trainer;
  return (
    <TrainingBar
      speed={speed}
      appliedSpeed={hud.speed}
      position={hud.positionSec}
      duration={hud.durationSec}
      loopA={loop.aSec}
      loopB={loop.bSec}
      loopOn={loop.enabled}
      loopError={loopError}
      countIn={countIn}
      countInOnLoop={countInOnLoop}
      kit={matchingPreset(activePieces)}
      piecesOpen={piecesOpen}
      activePieces={activePieces}
      midiLabel={midiStatusLabel(hud.midiStatus)}
      midiLive={hud.midiStatus === "connected"}
      hitNonce={hud.midiHitNonce}
      onSpeed={(rate) => {
        trainer.setSpeed(rate);
        void trainer.engine.setPlaybackRate(rate);
      }}
      onSeek={(sec) => trainer.engine.seekFile(sec)}
      onMarkA={() => {
        trainer.applyLoop(withMark(loop, "a", trainer.engine.positionSec()));
        trainer.setLoopError("");
      }}
      onMarkB={() => {
        trainer.applyLoop(withMark(loop, "b", trainer.engine.positionSec()));
        trainer.setLoopError("");
      }}
      onToggleLoop={() => {
        const result = toggleLoop(loop);
        trainer.applyLoop(result.marks);
        trainer.setLoopError(result.error ?? "");
      }}
      onClearLoop={trainer.resetPracticeLoop}
      onCountIn={(on) => {
        trainer.setCountIn(on);
        trainer.engine.setCountIn(on, countInOnLoop);
      }}
      onCountInLoop={(on) => {
        trainer.setCountInOnLoop(on);
        trainer.engine.setCountIn(countIn, on);
      }}
      onKit={(id) => trainer.applyPieces(piecesForPreset(id))}
      onTogglePieces={() => trainer.setPiecesOpen((open) => !open)}
      onClosePieces={() => trainer.setPiecesOpen(false)}
      onTogglePiece={(id: PieceId) => trainer.applyPieces(togglePiece(activePieces, id))}
      onOpenMidi={onMidi}
    />
  );
}

function SyncDrawer({ trainer }: { trainer: Trainer }) {
  return (
    <SyncStrip
      offsetMs={trainer.chart?.offsetMs ?? trainer.desk.offsetMs}
      enabled={!!trainer.chart}
      note={trainer.syncNote}
      onShift={trainer.shiftOffset}
      onCommit={(ms) => trainer.setSyncNote(`Offset ${formatOffsetMs(trainer.commitOffset(ms))}.`)}
      onReset={() => {
        trainer.commitOffset(0);
        trainer.setSyncNote("Offset zerado (0 ms).");
      }}
      onTap={trainer.tapFirstHit}
      onAuto={() => void trainer.runAutoSync()}
    />
  );
}

function SoundDrawer({ trainer, prefs }: { trainer: Trainer; prefs: Prefs }) {
  const { engine } = trainer;
  return (
    <div className="drawer-body">
      <h2>Som</h2>
      <label className="touch-check">
        <input
          type="checkbox"
          checked={trainer.metronome}
          onChange={(event) => {
            trainer.setMetronome(event.target.checked);
            engine.clock.setMetronome(event.target.checked);
          }}
        />
        Metrônomo
      </label>
      <label className="touch-check">
        <input
          type="checkbox"
          checked={trainer.hitSound}
          onChange={(event) => {
            trainer.setHitSound(event.target.checked);
            engine.clock.setHitSound(event.target.checked);
          }}
        />
        Som ao bater
      </label>
      <label className="touch-check">
        <input
          type="checkbox"
          checked={trainer.guide}
          onChange={(event) => {
            trainer.setGuide(event.target.checked);
            engine.clock.setGuide(event.target.checked);
          }}
        />
        Ouvir guia
      </label>
      <label className="slider-row">
        Início
        <select
          aria-label="Início"
          value={trainer.startMode}
          onChange={(event) => {
            const next = event.target.value as StartMode;
            trainer.setStartMode(next);
            engine.setStartMode(next);
          }}
        >
          {START_MODES.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </label>
      <label className="slider-row">
        BPM
        <input
          type="range"
          min={40}
          max={320}
          aria-label="BPM"
          value={trainer.bpm}
          onChange={(event) => {
            const value = +event.target.value;
            trainer.setBpm(value);
            engine.clock.setBpm(value);
          }}
        />
        <span className="val">{trainer.bpm}</span>
      </label>
      <label className="slider-row">
        Latência
        <input
          type="range"
          min={-100}
          max={100}
          aria-label="Latência"
          value={trainer.latency}
          onChange={(event) => {
            const value = +event.target.value;
            trainer.setLatency(value);
            engine.clock.setLatency(value);
          }}
        />
        <span className="val">{trainer.latency}</span>
      </label>
      <label className="slider-row">
        Zoom
        <input
          type="range"
          min={0.8}
          max={2}
          step={0.1}
          aria-label="Zoom"
          value={trainer.zoom}
          onChange={(event) => {
            const value = +event.target.value;
            trainer.setZoom(value);
            engine.setZoom(value);
          }}
        />
        <span className="val">{trainer.zoom.toFixed(1)}</span>
      </label>
      <h2>Pistas</h2>
      <div className="choice-row" role="group" aria-label="Pistas">
        <button
          type="button"
          className={`choice${prefs.laneLayout === "song" ? " is-on" : ""}`}
          data-lanes="song"
          aria-pressed={prefs.laneLayout === "song"}
          onClick={() => prefs.setLaneLayout("song")}
        >
          Só o que a música usa
        </button>
        <button
          type="button"
          className={`choice${prefs.laneLayout === "kit" ? " is-on" : ""}`}
          data-lanes="kit"
          aria-pressed={prefs.laneLayout === "kit"}
          onClick={() => prefs.setLaneLayout("kit")}
        >
          Meu kit
        </button>
      </div>
      <h2>Notas</h2>
      <div className="choice-row" role="group" aria-label="Estilo das notas">
        {STYLES.map((style) => (
          <button
            key={style.id}
            type="button"
            className={`choice${prefs.noteStyle === style.id ? " is-on" : ""}`}
            data-style={style.id}
            aria-pressed={prefs.noteStyle === style.id}
            onClick={() => prefs.setNoteStyle(style.id)}
          >
            {style.label}
          </button>
        ))}
      </div>
      <label className="touch-check">
        <input
          type="checkbox"
          checked={trainer.coloredNotes}
          onChange={(event) => {
            trainer.setColoredNotes(event.target.checked);
            engine.setColoredNotes(event.target.checked);
          }}
        />
        Notas coloridas
      </label>
      <label className="touch-check">
        <input type="checkbox" checked={prefs.pro} data-pro-toggle="" onChange={(event) => prefs.setPro(event.target.checked)} />
        Modo Pro
      </label>
      <h2>Botões</h2>
      <div className="choice-row" role="group" aria-label="Posição dos botões">
        {EDGES.map((edge) => (
          <button
            key={edge.id}
            type="button"
            className={`choice${prefs.dock === edge.id ? " is-on" : ""}`}
            data-dock-choice={edge.id}
            aria-pressed={prefs.dock === edge.id}
            onClick={() => prefs.setDock(edge.id)}
          >
            {edge.label}
          </button>
        ))}
      </div>
    </div>
  );
}
