import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_STEM_MUTE, scoreHasMixerAudio, type StemMuteState } from "./audio/StemMixer";
import { GameEngine, type HudSnapshot } from "./engine/GameEngine";
import { browserChartImport } from "./import/ChartImport";
import { PIECE_ORDER, PIECES } from "./pieces/mapping";
import { PRESETS } from "./score/presets";
import { chartNoteTimesSec, estimateOffset, formatOffsetMs, tapSyncOffsetMs } from "./audio/sync";
import { AudioDesk } from "./separate/AudioDesk";
import { applyOffset, sameChart, shellSong, withStemRefs } from "./separate/songAudio";
import type { ReadySeparation } from "./separate/run";
import { downloadSong } from "./song/download";
import type { Song } from "./song/types";
import type { ScoreAudio, StemId, VisualMode } from "./types/score";
import { ImportPanel } from "./ui/ImportPanel";
import { Modal } from "./ui/Modal";
import { SeparatePanel } from "./ui/SeparatePanel";
import "./styles/app.css";

const STEM_LABELS: { id: StemId; label: string }[] = [
  { id: "vocals", label: "Voz" },
  { id: "other", label: "Guitarra / other" },
  { id: "bass", label: "Baixo" },
  { id: "drums", label: "Bateria guia" },
];

const emptyHud: HudSnapshot = {
  combo: 0,
  mult: 1,
  score: 0,
  accuracy: 100,
  perfect: 0,
  earlyLate: 0,
  miss: 0,
  judgment: "—",
  judgmentClass: "",
  msText: "Δ 0 ms",
  playing: false,
  sectionLabel: "Seção: —",
  nextSection: { next: "—", current: "—", barsLeft: 0 },
  midiMonitor: "MIDI: —",
  midiDevices: [],
  midiSelectedId: "",
  flashPiece: null,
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
  const [stemMute, setStemMute] = useState<StemMuteState>({ ...DEFAULT_STEM_MUTE });
  const [stemSolo, setStemSolo] = useState<StemId | null>(null);
  const [stemsReady, setStemsReady] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [separateOpen, setSeparateOpen] = useState(false);
  const [chart, setChart] = useState<Song | null>(null);
  const [separated, setSeparated] = useState(false);
  const desk = audioDesk.current;
  const importer = chartImport.current;
  void rev;
  const [audioError, setAudioError] = useState("");
  const [syncNote, setSyncNote] = useState("");
  const [activeStems, setActiveStems] = useState<StemId[] | null>(null);

  useEffect(() => {
    if (!gameRef.current || !upperRef.current) return;
    engine.start(gameRef.current, upperRef.current);
    const unsub = engine.subscribe((snap) => setHud(snap));
    const soft = window.setInterval(() => setHud(engine.snapshot()), 250);
    return () => {
      unsub();
      clearInterval(soft);
      engine.stopLoop();
    };
  }, [engine]);

  async function openImported(song: Song, playback: ScoreAudio) {
    audioDesk.current.noteChartAudio(song.audio?.mix ?? "");
    audioDesk.current.adoptOffset(song.offsetMs);
    setPresetId("");
    setStemMute({ ...DEFAULT_STEM_MUTE });
    setStemSolo(null);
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
    const openedNew = !chart;
    setChart(next);
    if (openedNew) {
      setPresetId("");
      setBpm(Math.round(next.tempo[0]?.bpm ?? 120));
      await engine.loadImportedSong(next, null);
    }
    try {
      engine.attachSeparated({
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
    setStemMute({ ...DEFAULT_STEM_MUTE, drums: true });
    setStemsReady(true);
    setActiveStems(engine.loadedStemIds());
    bump();
    if (next.notes.length > 0) await runAutoSync(next);
  }

  function applyFullMix(on: boolean) {
    desk.setFullMix(on);
    engine.setFullMix(on);
    bump();
  }

  function toggleStemMute(id: StemId) {
    const next = !stemMute[id];
    const state = { ...stemMute, [id]: next };
    setStemMute(state);
    engine.setStemMuted(id, next);
  }

  function toggleStemSolo(id: StemId) {
    const next = stemSolo === id ? null : id;
    setStemSolo(next);
    engine.setStemSolo(next);
  }

  return (
    <div id="app">
      <header className="topbar">
        <div className="brand">DrumTrainner</div>
        <button type="button" className="btn primary" onClick={() => void onPlay()}>
          {hud.playing ? "Pausar" : "Play"}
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
setSeparated(false);
    setActiveStems(null);
                setStemsReady(false);
                audioDesk.current.clearLoadedAudio();
                bump();
                setStemMute({ ...DEFAULT_STEM_MUTE });
                setStemSolo(null);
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

        <label>
          MIDI
          <select
            value={hud.midiSelectedId}
            onChange={(e) => engine.input.selectDevice(e.target.value)}
          >
            <option value="">— sem dispositivo —</option>
            {hud.midiDevices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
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

      <div className={`mixerbar${stemsReady ? "" : " muted-bar"}`} aria-label="Mixer de stems">
        <strong>Mixer</strong>
        {audioError && (
          <span className="transcription-note" role="alert">
            {audioError}
          </span>
        )}
        <span className="mixer-hint">
          {separated
            ? "Separação local — sem bateria no volume cheio; a bateria original começa muda. O metrônomo foi desligado."
            : stemsReady && activeStems?.length === 1
              ? "Áudio do chart no relógio. O metrônomo foi desligado."
              : stemsReady
                ? "Stems no AudioContext — Ouvir/Solo ativos (acompanhamento ligado; bateria guia opcional)"
                : "Abra Áudio para carregar um arquivo ou separar a bateria"}
        </span>
        {separated && (
          <label className="stem-toggle">
            Volume da bateria{" "}
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(desk.drumsVolume * 100)}
              onChange={(event) => {
                const volume = desk.setDrumsVolumePercent(Number(event.target.value));
                engine.setStemVolume("drums", volume);
                engine.setStemMuted("drums", volume <= 0);
                setStemMute((state) => ({ ...state, drums: volume <= 0 }));
                bump();
              }}
            />
            <span className="val">{Math.round(desk.drumsVolume * 100)}</span>
          </label>
        )}
        {separated && (
          <label className="stem-toggle">
            <input
              type="checkbox"
              checked={desk.fullMix}
              onChange={(event) => applyFullMix(event.target.checked)}
            />{" "}
            Mix completo
          </label>
        )}
        {(activeStems ? STEM_LABELS.filter((stem) => activeStems.includes(stem.id)) : STEM_LABELS).map(({ id, label }) => (
          <div key={id} className="stem-row">
            <span className="stem-name">
              {separated && id === "other" && !activeStems?.includes("bass")
                ? "Sem bateria"
                : separated && id === "drums"
                  ? "Bateria original"
                  : !separated && id === "other" && activeStems?.length === 1
                    ? "Áudio do chart"
                    : label}
            </span>
            <label className="stem-toggle">
              <input
                type="checkbox"
                checked={!stemMute[id]}
                disabled={!stemsReady || desk.fullMix}
                onChange={() => toggleStemMute(id)}
              />{" "}
              Ouvir
            </label>
            <button
              type="button"
              className={`btn stem-solo${stemSolo === id ? " active-mode" : ""}`}
              disabled={!stemsReady || desk.fullMix}
              onClick={() => toggleStemSolo(id)}
            >
              Solo
            </button>
          </div>
        ))}
      </div>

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
          <div className="midi-monitor">{hud.midiMonitor}</div>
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
        </section>

        <aside className="panel">
          <h2>Julgamento</h2>
          <div className={`judgment-big ${hud.judgmentClass}`}>{hud.judgment}</div>
          <div className="ms-dev">{hud.msText}</div>
          <div className="counters">
            <div>
              <strong>{hud.perfect}</strong>
              <span>P</span>
            </div>
            <div>
              <strong>{hud.earlyLate}</strong>
              <span>C-T</span>
            </div>
            <div>
              <strong>{hud.miss}</strong>
              <span>E</span>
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
          const keyLabel = id === "kick" ? "Space" : p.keys.map((k) => k.toUpperCase()).join("/");
          return (
            <button
              key={id}
              type="button"
              className={`piece-btn${hud.flashPiece === id ? " flash" : ""}`}
              style={{ color: p.color }}
              onClick={() => engine.input.emit(id, 110)}
            >
              <div className="swatch" style={{ background: p.color }} />
              <div className="name">{p.label}</div>
              <div className="keys">
                {keyLabel} · {p.midi[0]}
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
            onFullMix={applyFullMix}
            onAutoSync={() => void runAutoSync()}
            onReady={(result, keepFour) => void onSeparated(result, keepFour)}
          />
        </Modal>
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

function AudioIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path d="M3 10v2M6 7v8M9 4v12M12 7v8M15 10v2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
