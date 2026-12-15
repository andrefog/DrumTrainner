import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  bandChoices,
  bandMenuLabel,
  initialMixRoute,
  stemGains,
  withBand,
  withDrums,
  withDrumsPercent,
  withFullMix,
  type BandId,
  type MixRoute,
} from "./audio/mixRouting";
import { scoreHasMixerAudio } from "./audio/StemMixer";
import { START_MODES, type StartMode } from "./audio/leadIn";
import { chartNoteTimesSec, estimateOffset, formatOffsetMs, tapSyncOffsetMs } from "./audio/sync";
import { GameEngine, type HudSnapshot } from "./engine/GameEngine";
import { browserChartImport } from "./import/ChartImport";
import { midiStatusLabel } from "./input/midiMap";
import { PIECE_ORDER, PIECES } from "./pieces/mapping";
import { PRESETS } from "./score/presets";
import { AudioDesk } from "./separate/AudioDesk";
import { applyOffset, sameChart, shellSong, withStemRefs } from "./separate/songAudio";
import type { ReadySeparation } from "./separate/run";
import { downloadSong } from "./song/download";
import type { Song } from "./song/types";
import type { PieceId, ScoreAudio, StemId, VisualMode } from "./types/score";
import { clearLoop, emptyLoop, toggleLoop, withMark, type LoopMarks } from "./train/loop";
import { matchingPreset, piecesForPreset, togglePiece } from "./train/pieces";
import { ChartEditor } from "./ui/ChartEditor";
import { ImportPanel } from "./ui/ImportPanel";
import { MidiPanel } from "./ui/MidiPanel";
import { Modal } from "./ui/Modal";
import { SeparatePanel } from "./ui/SeparatePanel";
import { SummaryModal } from "./ui/SummaryModal";
import { TrainingBar } from "./ui/TrainingBar";
import "./styles/app.css";

const emptyHud: HudSnapshot = {
  combo: 0,
  mult: 1,
  score: 0,
  accuracy: 100,
  perfect: 0,
  good: 0,
  miss: 0,
  maxCombo: 0,
  judgment: "—",
  judgmentClass: "",
  msText: "Δ 0 ms",
  timingLabel: "No tempo",
  timingMs: 0,
  timingGauge: 0,
  playing: false,
  sectionLabel: "Seção: —",
  nextSection: { next: "—", current: "—", barsLeft: 0 },
  midiMonitor: "MIDI: —",
  midiDevices: [],
  midiSelectedId: "",
  midiStatus: "disconnected",
  midiHitNonce: 0,
  midiHitText: "Nenhum hit ainda",
  learnPiece: null,
  midiNotes: {},
  flashPiece: null,
  countInBeat: null,
  speed: 1,
  positionSec: 0,
  durationSec: 1,
  loopA: null,
  loopB: null,
  loopOn: false,
  summary: null,
  summarySeq: 0,
};

export default function App() {
  const engine = useMemo(() => new GameEngine(), []);
  const gameRef = useRef<HTMLCanvasElement>(null);
  const upperRef = useRef<HTMLCanvasElement>(null);
  const [hud, setHud] = useState<HudSnapshot>(emptyHud);
  const [presetId, setPresetId] = useState("groove_verso");
  const [bpm, setBpm] = useState(100);
  const [latency, setLatency] = useState(0);
  const [zoom, setZoom] = useState(1.2);
  const [mode, setMode] = useState<VisualMode>("rockband");
  const [metronome, setMetronome] = useState(true);
  const [hitSound, setHitSound] = useState(true);
  const [guide, setGuide] = useState(false);
  const [coloredNotes, setColoredNotes] = useState(true);
  const chartImport = useRef(browserChartImport());
  const audioDesk = useRef(new AudioDesk());
  const [rev, setRev] = useState(0);
  const bump = useCallback(() => setRev((n) => n + 1), []);
  const routeRef = useRef<MixRoute>(initialMixRoute());
  const [route, setRoute] = useState<MixRoute>(routeRef.current);
  const [bandOpen, setBandOpen] = useState(false);
  const [startMode, setStartMode] = useState<StartMode>("silence");
  const [stemsReady, setStemsReady] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [separateOpen, setSeparateOpen] = useState(false);
  const [chart, setChart] = useState<Song | null>(null);
  const playbackRef = useRef<ScoreAudio | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [separated, setSeparated] = useState(false);
  const desk = audioDesk.current;
  const importer = chartImport.current;
  void rev;
  const [audioError, setAudioError] = useState("");
  const [syncNote, setSyncNote] = useState("");
  const [activeStems, setActiveStems] = useState<StemId[] | null>(null);
  const [speed, setSpeed] = useState(1);
  const [countIn, setCountIn] = useState(false);
  const [countInOnLoop, setCountInOnLoop] = useState(false);
  const [loop, setLoop] = useState<LoopMarks>(emptyLoop());
  const [loopError, setLoopError] = useState("");
  const [activePieces, setActivePieces] = useState<PieceId[]>([...PIECE_ORDER]);
  const [piecesOpen, setPiecesOpen] = useState(false);
  const [midiOpen, setMidiOpen] = useState(false);
  const [dismissedSummary, setDismissedSummary] = useState(0);
  const openSummary = hud.summary && hud.summarySeq !== dismissedSummary ? hud.summary : null;

  useEffect(() => {
    if (!gameRef.current || !upperRef.current) return;
    engine.start(gameRef.current, upperRef.current);
    const unsub = engine.subscribe((snap) => setHud(snap));
    const soft = window.setInterval(() => setHud(engine.snapshot()), 250);
    engine.setCountIn(false, false);
    engine.setActivePieces(PIECE_ORDER);
    return () => {
      unsub();
      clearInterval(soft);
      engine.stopLoop();
    };
  }, [engine]);

  async function openImported(song: Song, playback: ScoreAudio) {
    audioDesk.current.noteChartAudio(song.audio?.mix ?? "");
    audioDesk.current.adoptOffset(song.offsetMs);
    playbackRef.current = playback;
    setPresetId("");
    resetPracticeLoop();
    resetRoute();
    setBpm(Math.round(song.tempo[0]?.bpm ?? 120));
    const audible = scoreHasMixerAudio(playback);
    setChart(song);
    setSeparated(false);
    setActiveStems(null);
    setAudioError("");
    setStemsReady(false);
    bump();
    try {
      await engine.loadImportedSong(song, playback);
      const err = engine.stems.playbackError;
      const has = engine.hasStems();
      setStemsReady(has);
      setActiveStems(has ? engine.loadedStemIds() : null);
      if (err) {
        setAudioError(err);
      } else if (has) {
        quietClick();
      } else if (audible) {
        setAudioError("O chart abriu, mas o áudio não foi decodificado. Só o metrônomo vai tocar.");
      }
    } catch (caught) {
      setAudioError(caught instanceof Error ? caught.message : "Falha ao abrir o chart.");
    }
  }

  function quietClick() {
    engine.clock.metronome = false;
    setMetronome(false);
  }

  function resetPracticeLoop() {
    const cleared = clearLoop();
    setLoop(cleared);
    engine.setLoop(cleared);
    setLoopError("");
  }

  function applyLoop(next: LoopMarks) {
    setLoop(next);
    engine.setLoop(next);
  }

  function applyPieces(next: PieceId[]) {
    setActivePieces(next);
    engine.setActivePieces(next);
  }

  async function onPlay() {
    const err = await engine.togglePlay();
    setAudioError(err ?? "");
  }

  function commitOffset(ms: number, song: Song | null = chart): number {
    const nextMs = audioDesk.current.adoptOffset(ms);
    bump();
    if (song) {
      const next = applyOffset(song, nextMs);
      setChart(next);
      engine.setChartOffset(next.offsetMs / 1000);
    }
    return nextMs;
  }

  async function runAutoSync(song: Song | null = chart) {
    if (!song || song.notes.length === 0) {
      setSyncNote("Abra um chart com notas de bateria antes de sincronizar.");
      return;
    }
    const source = engine.stems.analysisSource();
    if (!source) {
      setSyncNote("Carregue um áudio para sincronizar.");
      return;
    }
    setSyncNote("Sincronizando…");
    await new Promise((resolve) => window.setTimeout(resolve, 0));
    const result = estimateOffset({
      samples: source.samples,
      sampleRate: source.sampleRate,
      noteTimesSec: chartNoteTimesSec(song),
      kind: source.kind,
    });
    if (result.applied) commitOffset(result.offsetMs, song);
    setSyncNote(result.message);
  }

  function tapFirstHit() {
    if (!chart || chart.notes.length === 0) {
      setSyncNote("Abra um chart com notas de bateria antes de marcar a primeira batida.");
      return;
    }
    if (!engine.clock.playing && !engine.clock.paused) {
      setSyncNote("Dê Play e clique em 1ª batida aqui no instante da primeira batida.");
      return;
    }
    const times = chartNoteTimesSec(chart);
    const position = engine.clock.audioTimeForBeat(engine.clock.currentBeat());
    const ms = tapSyncOffsetMs(times[0], position);
    commitOffset(ms);
    setSyncNote(`1ª batida alinhada em ${formatOffsetMs(ms)}.`);
  }

  function shiftOffset(delta: number) {
    if (!chart) return;
    const nextMs = commitOffset(chart.offsetMs + delta);
    setSyncNote(`Offset ${formatOffsetMs(nextMs)}.`);
  }

  async function onSeparated(result: ReadySeparation, keepFour: boolean) {
    const next = chart ? withStemRefs(chart, result.fileName) : shellSong(result.fileName);
    playbackRef.current = null;
    const openedNew = !chart;
    setChart(next);
    if (openedNew) {
      setPresetId("");
      setBpm(Math.round(next.tempo[0]?.bpm ?? 120));
      await engine.loadImportedSong(next, null);
    }
    try {
      await engine.attachSeparated({
        sampleRate: result.sampleRate,
        noDrums: result.noDrums,
        drums: result.drums,
        bass: keepFour ? result.bass : undefined,
        other: keepFour ? result.other : undefined,
        vocals: keepFour ? result.vocals : undefined,
        fullMix: result.fullMix,
      });
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Falha ao colocar as faixas no player.";
      setAudioError(message);
      return;
    }
    if (!engine.hasStems()) {
      setAudioError(engine.stems.playbackError ?? "A separação terminou, mas nenhuma faixa entrou no player.");
      return;
    }
    quietClick();
    setSeparated(true);
    resetRoute();
    setStemsReady(true);
    setActiveStems(engine.loadedStemIds());
    bump();
    if (next.notes.length > 0) await runAutoSync(next);
    engine.armLeadIn();
    bump();
  }

  function resetRoute() {
    const next = initialMixRoute();
    routeRef.current = next;
    setRoute(next);
    pushRoute(next, null);
  }

  function updateRoute(change: (route: MixRoute) => MixRoute) {
    const prev = routeRef.current;
    const next = change(prev);
    routeRef.current = next;
    setRoute(next);
    pushRoute(next, prev);
    bump();
  }

  function pushRoute(next: MixRoute, prev: MixRoute | null) {
    const gains = stemGains(next);
    desk.fullMix = next.fullMix;
    desk.drumsVolume = next.drumsVolume;
    if (!prev || next.fullMix !== prev.fullMix) engine.setFullMix(next.fullMix);
    (["vocals", "other", "bass", "drums"] as const).forEach((id) => {
      engine.setStemMuted(id, gains[id] <= 0);
      engine.setStemVolume(id, id === "drums" ? gains.drums : 1);
    });
  }

  function openEditor() {
    setImportOpen(false);
    setSeparateOpen(false);
    setMidiOpen(false);
    if (hud.playing || hud.countInBeat != null) void engine.togglePlay();
    setEditorOpen(true);
  }

  async function testEdited(song: Song, keepAudio: boolean) {
    setEditorOpen(false);
    setPresetId("");
    resetPracticeLoop();
    setBpm(Math.round(song.tempo[0]?.bpm ?? 120));
    setChart(song);
    if (!keepAudio) {
      setSeparated(false);
      setActiveStems(null);
      setStemsReady(false);
      audioDesk.current.clearLoadedAudio();
      resetRoute();
      playbackRef.current = null;
    }
    try {
      const ready = await engine.applyEditedChart(song, keepAudio);
      setStemsReady(ready);
      if (ready) setActiveStems(engine.loadedStemIds());
      setAudioError(engine.stems.playbackError ?? "");
    } catch (caught) {
      setAudioError(caught instanceof Error ? caught.message : "Falha ao abrir o chart.");
    }
  }

  const choices = bandChoices(separated, activeStems ?? []);
  const hasDrums = separated && (activeStems?.includes("drums") ?? false);

  return (
    <div id="app">
      <header className="topbar">
        <div className="brand">DrumTrainner</div>
        <button type="button" className="btn primary" onClick={() => void onPlay()}>
          {hud.countInBeat ? "Contagem" : hud.playing ? "Pausar" : "Play"}
        </button>
        <button type="button" className="btn" onClick={() => engine.stopReset()}>
          Parar e Zerar
        </button>

        <label>
          Treino
          <select
            value={presetId}
            onChange={(e) => {
              const id = e.target.value;
              setPresetId(id);
              if (id) {
                setChart(null);
                playbackRef.current = null;
                setSeparated(false);
                setActiveStems(null);
                setStemsReady(false);
                audioDesk.current.clearLoadedAudio();
                resetPracticeLoop();
                resetRoute();
                void engine.loadPreset(id);
                setBpm(PRESETS[id].bpm);
              }
            }}
          >
            <option value="">— personalizado —</option>
            {Object.entries(PRESETS).map(([id, s]) => (
              <option key={id} value={id}>
                {s.title}
              </option>
            ))}
          </select>
        </label>

        <label>
          BPM{" "}
          <input
            type="range"
            min={40}
            max={320}
            value={bpm}
            onChange={(e) => {
              const v = +e.target.value;
              setBpm(v);
              engine.clock.setBpm(v);
            }}
          />
          <span className="val">{bpm}</span>
        </label>
        <label>
          Latência{" "}
          <input
            type="range"
            min={-100}
            max={100}
            value={latency}
            onChange={(e) => {
              const v = +e.target.value;
              setLatency(v);
              engine.clock.latencyMs = v;
            }}
          />
          <span className="val">{latency}</span>ms
        </label>
        <label>
          Zoom Temporal{" "}
          <input
            type="range"
            min={0.8}
            max={2.0}
            step={0.1}
            value={zoom}
            onChange={(e) => {
              const v = +e.target.value;
              setZoom(v);
              engine.setZoom(v);
            }}
          />
          <span className="val">{zoom.toFixed(1)}</span>x
        </label>

        <div className="check-group">
          <label>
            <input
              type="checkbox"
              checked={metronome}
              onChange={(e) => {
                setMetronome(e.target.checked);
                engine.clock.metronome = e.target.checked;
              }}
            />{" "}
            Metrônomo
          </label>
          <label>
            <input
              type="checkbox"
              checked={hitSound}
              onChange={(e) => {
                setHitSound(e.target.checked);
                engine.clock.hitSound = e.target.checked;
              }}
            />{" "}
            Som ao bater
          </label>
          <label>
            <input
              type="checkbox"
              checked={guide}
              onChange={(e) => {
                setGuide(e.target.checked);
                engine.clock.guide = e.target.checked;
              }}
            />{" "}
            Ouvir Guia
          </label>
          <label title="Sem silêncio inicial corta só o silêncio morto. Entrada da bateria começa 2 segundos antes da primeira batida. Desde o início toca do zero.">
            Início
            <select
              className="start-mode"
              aria-label="Início"
              value={startMode}
              onChange={(event) => {
                const mode = event.target.value as StartMode;
                setStartMode(mode);
                engine.setStartMode(mode);
              }}
            >
              {START_MODES.map((mode) => (
                <option key={mode.id} value={mode.id}>
                  {mode.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="mode-group" role="group" aria-label="Modo visual">
          {(
            [
              ["rockband", "Rock Band 3D"],
              ["melodics", "Melodics"],
              ["staff", "Partitura"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`btn${mode === id ? " active-mode" : ""}`}
              onClick={() => {
                setMode(id);
                engine.setMode(id);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <div className="dock">
        <button
          type="button"
          className={`icon-btn${importOpen ? " active-mode" : ""}`}
          title="Importar chart MIDI, .chart ou pasta da música"
          aria-label="Importar chart"
          onClick={() => {
            setSeparateOpen(false);
            setImportOpen(true);
          }}
        >
          <ChartIcon />
          Importar chart
        </button>
        <button
          type="button"
          className="icon-btn"
          title="Editar o chart atual ou criar um exercício do zero"
          aria-label="Editor de chart"
          onClick={openEditor}
        >
          <EditorIcon />
          Editor de chart
        </button>
        <button
          type="button"
          className={`icon-btn${separateOpen ? " active-mode" : ""}`}
          title="Carregar áudio local e separar a bateria no navegador"
          aria-label="Áudio e separação"
          onClick={() => {
            setImportOpen(false);
            setSeparateOpen(true);
          }}
        >
          <AudioIcon />
          Áudio
        </button>
        <span className="pill" title={chart ? chart.title : "Nenhum chart carregado"}>
          Chart: {chart ? (chart.artist ? `${chart.artist} — ${chart.title}` : chart.title) : "nenhum"}
        </span>
        <span className="pill" title={desk.audioPill()}>
          Áudio: {desk.audioPill()}
        </span>
      </div>

      <SyncStrip
        offsetMs={chart?.offsetMs ?? desk.offsetMs}
        enabled={!!chart}
        note={syncNote}
        onShift={shiftOffset}
        onCommit={(ms) => {
          const nextMs = commitOffset(ms);
          setSyncNote(`Offset ${formatOffsetMs(nextMs)}.`);
        }}
        onReset={() => {
          commitOffset(0);
          setSyncNote("Offset zerado (0 ms).");
        }}
        onTap={tapFirstHit}
        onAuto={() => void runAutoSync()}
      />

      <div className={`mixerbar${stemsReady ? "" : " muted-bar"}`} aria-label="Mixer de faixas">
        <strong>Mixer</strong>
        {audioError && (
          <span className="transcription-note" role="alert">
            {audioError}
          </span>
        )}
        <span className="mixer-hint">
          {route.fullMix
            ? "Mix completo — as faixas individuais estão desligadas."
            : separated
              ? "Faixas separadas. A bateria começa desligada."
              : stemsReady
                ? "Áudio do chart no relógio. O metrônomo foi desligado."
                : "Abra Áudio para carregar um arquivo ou separar a bateria"}
        </span>
        {separated && (
          <label className="stem-toggle">
            <input
              type="checkbox"
              checked={route.fullMix}
              onChange={(event) => updateRoute((current) => withFullMix(current, event.target.checked))}
            />{" "}
            Mix completo
          </label>
        )}
        {choices.length > 0 && (
        <BandMenu
          label={bandMenuLabel(route, choices)}
          choices={choices}
          route={route}
          open={bandOpen}
          disabled={!stemsReady || route.fullMix || choices.length === 0}
          onToggleOpen={() => setBandOpen((open) => !open)}
          onClose={() => setBandOpen(false)}
          onCheck={(id, on) => updateRoute((current) => withBand(current, id, on))}
        />
        )}
        {hasDrums && (
          <label className="stem-toggle">
            <input
              type="checkbox"
              checked={route.drumsOn}
              disabled={route.fullMix}
              onChange={(event) => updateRoute((current) => withDrums(current, event.target.checked))}
            />{" "}
            Bateria
          </label>
        )}
        {hasDrums && route.drumsOn && !route.fullMix && (
          <label className="stem-toggle">
            Volume da bateria{" "}
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(route.drumsVolume * 100)}
              onChange={(event) => updateRoute((current) => withDrumsPercent(current, Number(event.target.value)))}
            />
            <span className="val">{Math.round(route.drumsVolume * 100)}</span>
          </label>
        )}
      </div>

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
          setSpeed(rate);
          void engine.setPlaybackRate(rate);
        }}
        onSeek={(sec) => engine.seekFile(sec)}
        onMarkA={() => {
          applyLoop(withMark(loop, "a", engine.positionSec()));
          setLoopError("");
        }}
        onMarkB={() => {
          applyLoop(withMark(loop, "b", engine.positionSec()));
          setLoopError("");
        }}
        onToggleLoop={() => {
          const result = toggleLoop(loop);
          applyLoop(result.marks);
          setLoopError(result.error ?? "");
        }}
        onClearLoop={resetPracticeLoop}
        onCountIn={(on) => {
          setCountIn(on);
          engine.setCountIn(on, countInOnLoop);
        }}
        onCountInLoop={(on) => {
          setCountInOnLoop(on);
          engine.setCountIn(countIn, on);
        }}
        onKit={(id) => applyPieces(piecesForPreset(id))}
        onTogglePieces={() => setPiecesOpen((open) => !open)}
        onClosePieces={() => setPiecesOpen(false)}
        onTogglePiece={(id) => applyPieces(togglePiece(activePieces, id))}
        onOpenMidi={() => {
          setImportOpen(false);
          setSeparateOpen(false);
          setMidiOpen(true);
        }}
      />

      <div className="upper-staff-wrap">
        <div className="section-label">{hud.sectionLabel}</div>
        <canvas ref={upperRef} width={1400} height={70} />
      </div>

      <div className="main">
        <aside className="panel">
          <h2>Desempenho</h2>
          <div>
            <div className="stat-label">Combo</div>
            <div className="stat-big">{hud.combo}</div>
            <div className="stat-label">máximo {hud.maxCombo}</div>
          </div>
          <div>
            <div className="stat-row">
              <span className="stat-label">Multiplicador</span>
              <strong>{hud.mult}x</strong>
            </div>
            <div className="mult-track">
              <div className="mult-fill" style={{ width: `${hud.mult * 25}%` }} />
            </div>
          </div>
          <div className="stat-row">
            <span className="stat-label">Pontuação</span>
            <strong>{hud.score}</strong>
          </div>
          <div className="stat-row">
            <span className="stat-label">Precisão</span>
            <strong>{hud.accuracy}%</strong>
          </div>
          <div className="midi-monitor">{hud.midiHitText}</div>
        </aside>

        <section className="center-stage">
          <label className={`staff-opts${mode === "staff" ? " visible" : ""}`}>
            <input
              type="checkbox"
              checked={coloredNotes}
              onChange={(e) => {
                setColoredNotes(e.target.checked);
                engine.setColoredNotes(e.target.checked);
              }}
            />{" "}
            Notas Coloridas
          </label>
          <canvas ref={gameRef} width={960} height={540} />
          {hud.countInBeat != null && (
            <div className="count-in" aria-live="polite">
              {[1, 2, 3, 4].map((beat) => (
                <span key={beat} className={beat === hud.countInBeat ? "on" : beat < (hud.countInBeat ?? 0) ? "done" : ""}>
                  {beat}
                </span>
              ))}
            </div>
          )}
        </section>

        <aside className="panel">
          <h2>Julgamento</h2>
          <div className={`judgment-big ${hud.judgmentClass}`}>{hud.judgment}</div>
          <div className="ms-dev">{hud.msText}</div>
          <div className={`timing-readout timing-${hud.timingLabel === "Correndo" ? "rush" : hud.timingLabel === "Atrasando" ? "drag" : "lock"}`}>
            {hud.timingLabel === "No tempo"
              ? "No tempo"
              : `${hud.timingLabel} ${Math.abs(hud.timingMs)} ms`}
          </div>
          <div className="timing-gauge" aria-hidden="true">
            <div className="timing-needle" style={{ left: `${((hud.timingGauge + 1) / 2) * 100}%` }} />
          </div>
          <div className="counters">
            <div>
              <strong>{hud.perfect}</strong>
              <span>Perfeito</span>
            </div>
            <div>
              <strong>{hud.good}</strong>
              <span>Bom</span>
            </div>
            <div>
              <strong>{hud.miss}</strong>
              <span>Erro</span>
            </div>
          </div>
          <div className="next-card">
            <div className="title">Próxima Seção</div>
            <div className="meta">
              <strong>{hud.nextSection.next}</strong>
              <br />
              Atual: {hud.nextSection.current}
              <br />
              Faltam {hud.nextSection.barsLeft} compasso(s)
            </div>
          </div>
        </aside>
      </div>

      <footer className="footer">
        {PIECE_ORDER.map((id) => {
          const p = PIECES[id];
          const keyLabel = id === "kick" ? "Espaço" : p.keys.filter((key) => key !== " ").map((key) => key.toUpperCase()).join("/");
          const notes = hud.midiNotes[id] ?? p.midi;
          const enabled = activePieces.includes(id);
          return (
            <button
              key={id}
              type="button"
              className={`piece-btn${hud.flashPiece === id ? " flash" : ""}${enabled ? "" : " inactive"}`}
              style={{ color: p.color }}
              onClick={() => engine.input.emit(id, 110)}
            >
              <div className="swatch" style={{ background: p.color }} />
              <div className="name">{p.label}</div>
              <div className="keys">
                {keyLabel} · {notes.slice(0, 2).join("/")}
              </div>
            </button>
          );
        })}
      </footer>
      {importOpen && (
        <Modal title="Importar chart" onClose={() => setImportOpen(false)}>
          <ImportPanel
            importer={importer}
            onChange={bump}
            onOpen={(song, audio) => {
              setImportOpen(false);
              void openImported(song, audio);
            }}
            onExport={(song) => downloadSong(chart && sameChart(chart, song) ? chart : song)}
          />
        </Modal>
      )}
      {midiOpen && (
        <Modal title="MIDI e pads" onClose={() => {
          engine.input.armLearn(null);
          setMidiOpen(false);
        }}>
          <MidiPanel
            statusLabel={midiStatusLabel(hud.midiStatus)}
            devices={hud.midiDevices}
            selectedId={hud.midiSelectedId}
            hitText={hud.midiHitText}
            hitNonce={hud.midiHitNonce}
            learnPiece={hud.learnPiece}
            notes={hud.midiNotes}
            onSelect={(id) => engine.input.selectDevice(id)}
            onArm={(piece) => engine.input.armLearn(piece)}
            onReset={() => engine.input.resetPadMap()}
          />
        </Modal>
      )}
      {openSummary && (
        <Modal title="Resumo da música" onClose={() => setDismissedSummary(hud.summarySeq)}>
          <SummaryModal
            summary={openSummary}
            onClose={() => setDismissedSummary(hud.summarySeq)}
            onReplay={() => {
              setDismissedSummary(hud.summarySeq);
              void engine.replay();
            }}
          />
        </Modal>
      )}
      {separateOpen && (
        <Modal title="Áudio e separação" onClose={() => setSeparateOpen(false)}>
          <SeparatePanel
            desk={desk}
            onChange={bump}
            context={() => engine.clock.ensure()}
            offsetMs={chart?.offsetMs ?? desk.offsetMs}
            onOffset={(ms) => {
              const nextMs = commitOffset(ms);
              setSyncNote(`Offset ${formatOffsetMs(nextMs)}.`);
            }}
            onFullMix={(on) => updateRoute((current) => withFullMix(current, on))}
            onAutoSync={() => void runAutoSync()}
            onReady={(result, keepFour) => void onSeparated(result, keepFour)}
          />
        </Modal>
      )}
      {editorOpen && (
        <ChartEditor
          source={chart}
          backingUrl={playbackRef.current?.backing ?? null}
          canKeepAudio={stemsReady}
          onClose={() => setEditorOpen(false)}
          onTest={(song, keepAudio) => void testEdited(song, keepAudio)}
        />
      )}
    </div>
  );
}

function BandMenu({
  label,
  choices,
  route,
  open,
  disabled,
  onToggleOpen,
  onClose,
  onCheck,
}: {
  label: string;
  choices: { id: BandId; label: string }[];
  route: MixRoute;
  open: boolean;
  disabled: boolean;
  onToggleOpen: () => void;
  onClose: () => void;
  onCheck: (id: BandId, on: boolean) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (!ref.current?.contains(event.target as Node)) onClose();
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  return (
    <div className="band-menu" ref={ref}>
      <button type="button" className="btn tiny" disabled={disabled} aria-expanded={open} onClick={onToggleOpen}>
        {label}
      </button>
      {open && !disabled && (
        <div className="band-pop" role="group" aria-label="Faixas da banda">
          {choices.map((choice) => (
            <label key={choice.id}>
              <input
                type="checkbox"
                checked={route.band[choice.id]}
                onChange={(event) => onCheck(choice.id, event.target.checked)}
              />{" "}
              {choice.label}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

function SyncStrip({
  offsetMs,
  enabled,
  note,
  onShift,
  onCommit,
  onReset,
  onTap,
  onAuto,
}: {
  offsetMs: number;
  enabled: boolean;
  note: string;
  onShift: (delta: number) => void;
  onCommit: (ms: number) => void;
  onReset: () => void;
  onTap: () => void;
  onAuto: () => void;
}) {
  const span = Math.max(15000, Math.abs(offsetMs));
  const nudges = [
    [-1000, "−1 s"],
    [-100, "−100 ms"],
    [-10, "−10 ms"],
    [10, "+10 ms"],
    [100, "+100 ms"],
    [1000, "+1 s"],
  ] as const;
  return (
    <div className="syncbar" aria-label="Sincronização">
      <strong>Sincronização</strong>
      {nudges.slice(0, 3).map(([delta, label]) => (
        <button key={delta} type="button" className="btn tiny" disabled={!enabled} onClick={() => onShift(delta)}>
          {label}
        </button>
      ))}
      <input
        type="number"
        aria-label="Offset em milissegundos"
        value={offsetMs}
        disabled={!enabled}
        onChange={(event) => {
          const ms = Math.round(Number(event.target.value));
          if (Number.isFinite(ms)) onCommit(ms);
        }}
      />
      <span>ms</span>
      {nudges.slice(3).map(([delta, label]) => (
        <button key={delta} type="button" className="btn tiny" disabled={!enabled} onClick={() => onShift(delta)}>
          {label}
        </button>
      ))}
      <input
        type="range"
        min={-span}
        max={span}
        step={1}
        value={Math.max(-span, Math.min(span, offsetMs))}
        disabled={!enabled}
        aria-label="Ajuste do offset"
        onChange={(event) => onCommit(Number(event.target.value))}
      />
      <button type="button" className="btn tiny" disabled={!enabled} onClick={onReset}>
        Zerar (0 ms)
      </button>
      <button
        type="button"
        className="btn tiny"
        disabled={!enabled}
        title="Com o áudio tocando, clique no instante exato em que você ouve a primeira batida da bateria. O chart encosta nesse ponto."
        onClick={onTap}
      >
        1ª batida aqui
      </button>
      <button type="button" className="btn tiny" disabled={!enabled} onClick={onAuto}>
        Auto-sincronizar
      </button>
      {note ? <span className="sync-note">{note}</span> : null}
    </div>
  );
}

function ChartIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <rect x="3" y="2" width="12" height="14" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M6 6h6M6 9h6M6 12h4" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

function EditorIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path d="M3 14.5V11l8-8 3.5 3.5-8 8H3z" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M9.5 4.5l3.5 3.5" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

function AudioIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path d="M3 10v2M6 7v8M9 4v12M12 7v8M15 10v2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
