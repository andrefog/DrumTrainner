import { useEffect, useMemo, useRef, useState } from "react";
import {
  ApiError,
  capabilitiesSummary,
  createFixtureJob,
  createUploadJob,
  createUrlJob,
  formatJobDoneMessage,
  formatJobFailureMessage,
  formatJobProgress,
  getJob,
  getJobScore,
  listCapabilities,
  mapApiError,
  TRANSCRIPTION_PROVISIONAL_NOTE_PT,
  urlProcessingBlocked,
  type Capabilities,
  type JobStatus,
} from "./api/client";
import { DEFAULT_STEM_MUTE, scoreHasMixerAudio, type StemMuteState } from "./audio/StemMixer";
import { GameEngine, type HudSnapshot } from "./engine/GameEngine";
import { PIECE_ORDER, PIECES } from "./pieces/mapping";
import { PRESETS } from "./score/presets";
import { applyOffset, sameChart, shellSong, withStemRefs } from "./separate/songAudio";
import type { ReadySeparation } from "./separate/run";
import { downloadSong } from "./song/download";
import type { Song } from "./song/types";
import type { ScoreAudio, StemId, VisualMode } from "./types/score";
import { ImportPanel } from "./ui/ImportPanel";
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
  const [url, setUrl] = useState("");
  const [jobStatus, setJobStatus] = useState("Backend: aguardando…");
  const [jobTone, setJobTone] = useState<"ok" | "warn" | "err" | "info">("info");
  const [caps, setCaps] = useState<Capabilities | null>(null);
  const [busy, setBusy] = useState(false);
  const [stemMute, setStemMute] = useState<StemMuteState>({ ...DEFAULT_STEM_MUTE });
  const [stemSolo, setStemSolo] = useState<StemId | null>(null);
  const [stemsReady, setStemsReady] = useState(false);
  const [transcriptionProvisional, setTranscriptionProvisional] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [separateOpen, setSeparateOpen] = useState(false);
  const [chart, setChart] = useState<Song | null>(null);
  const [separated, setSeparated] = useState(false);
  const [drumsVolume, setDrumsVolume] = useState(0);
  const [fullMixOn, setFullMixOn] = useState(false);
  const [audioError, setAudioError] = useState("");
  const [activeStems, setActiveStems] = useState<StemId[] | null>(null);
  const urlBlock = urlProcessingBlocked(caps);

  useEffect(() => {
    if (!gameRef.current || !upperRef.current) return;
    engine.start(gameRef.current, upperRef.current);
    const unsub = engine.subscribe((snap) => setHud(snap));
    // Soft HUD refresh for section label / next-section while playing
    const soft = window.setInterval(() => setHud(engine.snapshot()), 250);
    void listCapabilities()
      .then((c) => {
        setCaps(c);
        const block = urlProcessingBlocked(c);
        setJobTone(block ? "warn" : "ok");
        setJobStatus(capabilitiesSummary(c) + (block ? ` · ${block}` : ""));
      })
      .catch((e) => {
        setJobTone("warn");
        setJobStatus(`${mapApiError(e, "generic")} — presets locais ainda funcionam`);
      });
    return () => {
      unsub();
      clearInterval(soft);
      engine.stopLoop();
    };
  }, [engine]);

  async function pollJob(id: string) {
    let last: JobStatus | null = null;
    let networkBlips = 0;

    for (let i = 0; i < 180; i++) {
      try {
        const st = await getJob(id);
        last = st;
        networkBlips = 0;
        setJobTone("info");
        setJobStatus(formatJobProgress(st));
        if (st.status === "done") {
          const score = await getJobScore(id);
          setBpm(score.bpm);
          setPresetId("");
          setStemMute({ ...DEFAULT_STEM_MUTE });
          setStemSolo(null);
          // Enable Ouvir/Solo as soon as the score exposes stem URLs (do not wait on decode).
          const hasUrls = scoreHasMixerAudio(score.audio);
          setStemsReady(hasUrls);
          setTranscriptionProvisional(
            score.meta?.transcription === "provisional" ||
              st.mode === "demucs" ||
              st.mode === "demucs_service",
          );
          const decoded = await engine.loadScore(score);
          // Keep enabled if URLs exist even when a stem fails to decode; otherwise use buffers.
          setStemsReady(hasUrls || decoded || engine.hasStems());
          const msg = formatJobDoneMessage(st, score.title);
          if (st.mode === "demucs" || st.mode === "demucs_service" || st.mode === "fixture") {
            setJobTone("ok");
          } else {
            setJobTone("warn");
          }
          setJobStatus(msg);
          return;
        }
        if (st.status === "error") {
          setJobTone("err");
          setJobStatus(formatJobFailureMessage(st, caps));
          return;
        }
      } catch (e) {
        const mapped = mapApiError(e, "job");
        const code = e instanceof ApiError ? e.code : null;
        if (code === "job_not_found") {
          setJobTone("err");
          const kept = last
            ? `Último passo: ${formatJobProgress(last)}. ${mapped}`
            : mapped;
          setJobStatus(kept);
          return;
        }
        // uvicorn --reload blip: keep last step/percent and retry briefly
        networkBlips += 1;
        if (networkBlips <= 8) {
          setJobTone("warn");
          setJobStatus(
            last
              ? `${formatJobProgress(last)} · reconectando ao servidor…`
              : "Reconectando ao backend (possível reload)…",
          );
        } else {
          setJobTone("err");
          setJobStatus(
            last
              ? `${formatJobProgress(last)}. ${mapped}`
              : mapped,
          );
          return;
        }
      }
      await new Promise((r) => setTimeout(r, 1000));
    }
    setJobTone("err");
    setJobStatus(
      last
        ? `Timeout em «${formatJobProgress(last)}» — tente Processar URL de novo.`
        : "Timeout aguardando job — tente Processar URL de novo.",
    );
  }

  async function runFixture() {
    setBusy(true);
    setJobTone("info");
    setJobStatus("Job — · Na fila · 0%");
    try {
      const job = await createFixtureJob();
      await pollJob(job.id);
    } catch (e) {
      setJobTone("err");
      setJobStatus(mapApiError(e, "fixture"));
    } finally {
      setBusy(false);
    }
  }

  async function runUrl() {
    if (!url.trim()) return;
    if (urlBlock) {
      setJobTone("err");
      setJobStatus(urlBlock);
      return;
    }
    setBusy(true);
    setJobTone("info");
    setJobStatus("Job — · Na fila · 0%");
    try {
      const job = await createUrlJob(url.trim());
      await pollJob(job.id);
    } catch (e) {
      setJobTone("err");
      setJobStatus(mapApiError(e, "url"));
    } finally {
      setBusy(false);
    }
  }

  async function runUpload(file: File | null) {
    if (!file) return;
    if (urlBlock) {
      setJobTone("err");
      setJobStatus(urlBlock);
      return;
    }
    setBusy(true);
    setJobTone("info");
    setJobStatus("Job — · Na fila · 0%");
    try {
      const job = await createUploadJob(file);
      await pollJob(job.id);
    } catch (e) {
      setJobTone("err");
      setJobStatus(mapApiError(e, "upload"));
    } finally {
      setBusy(false);
    }
  }

  async function openImported(song: Song, playback: ScoreAudio) {
    setPresetId("");
    setTranscriptionProvisional(false);
    setStemMute({ ...DEFAULT_STEM_MUTE });
    setStemSolo(null);
    setBpm(Math.round(song.tempo[0]?.bpm ?? 120));
    const audible = scoreHasMixerAudio(playback);
    setStemsReady(audible);
    setJobTone("ok");
    setJobStatus(`Chart «${song.title}» · ${song.notes.length} notas`);
    setChart(song);
    setSeparated(false);
    setFullMixOn(false);
    setActiveStems(null);
    setAudioError("");
    setStemsReady(false);
    try {
      await engine.loadImportedSong(song, playback);
      const err = engine.stems.playbackError;
      const has = engine.hasStems();
      setStemsReady(has);
      setActiveStems(has ? engine.loadedStemIds() : null);
      if (err) {
        setAudioError(err);
        setJobTone("err");
        setJobStatus(err);
      } else if (has) {
        quietClick();
      } else if (audible) {
        const missed = "O chart abriu, mas o áudio não foi decodificado. Só o metrônomo vai tocar.";
        setAudioError(missed);
        setJobTone("err");
        setJobStatus(missed);
      }
    } catch (caught) {
      setJobTone("err");
      setJobStatus(caught instanceof Error ? caught.message : "Falha ao abrir o chart");
    }
  }

  function quietClick() {
    engine.clock.metronome = false;
    setMetronome(false);
  }

  async function onPlay() {
    const err = await engine.togglePlay();
    setAudioError(err ?? "");
    if (err) {
      setJobTone("err");
      setJobStatus(err);
    }
  }

  function nudgeOffset(nextMs: number) {
    if (!chart) return;
    const next = applyOffset(chart, nextMs);
    setChart(next);
    engine.setChartOffset(next.offsetMs / 1000);
  }

  async function onSeparated(result: ReadySeparation, keepFour: boolean) {
    const next = chart ? withStemRefs(chart, result.fileName) : shellSong(result.fileName);
    const openedNew = !chart;
    setChart(next);
    if (openedNew) {
      setPresetId("");
      setTranscriptionProvisional(false);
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
      setJobTone("err");
      setJobStatus(message);
      return;
    }
    if (!engine.hasStems()) {
      const message = engine.stems.playbackError ?? "A separação terminou, mas nenhuma faixa entrou no player.";
      setAudioError(message);
      setJobTone("err");
      setJobStatus(message);
      return;
    }
    quietClick();
    setSeparated(true);
    setDrumsVolume(0);
    setFullMixOn(false);
    setStemMute({ ...DEFAULT_STEM_MUTE, drums: true });
    setStemsReady(true);
    setActiveStems(engine.loadedStemIds());
    setJobTone("ok");
    setJobStatus(
      result.fromCache
        ? `Faixas em cache · ${result.fileName}`
        : `Separação pronta (${result.backend === "webgpu" ? "WebGPU" : "WASM"}) · ${result.fileName}`,
    );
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
                setFullMixOn(false);
                setActiveStems(null);
                setStemsReady(false);
                setTranscriptionProvisional(false);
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
        {chart && (
          <label>
            Offset{" "}
            <button type="button" className="btn tiny" onClick={() => nudgeOffset(chart.offsetMs - 10)}>-10</button>
            <button type="button" className="btn tiny" onClick={() => nudgeOffset(chart.offsetMs - 1)}>-1</button>
            <input
              type="number"
              value={chart.offsetMs}
              onChange={(event) => {
                const ms = Math.round(Number(event.target.value));
                if (Number.isFinite(ms)) nudgeOffset(ms);
              }}
            />
            <button type="button" className="btn tiny" onClick={() => nudgeOffset(chart.offsetMs + 1)}>+1</button>
            <button type="button" className="btn tiny" onClick={() => nudgeOffset(chart.offsetMs + 10)}>+10</button>
            ms
          </label>
        )}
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

      <div className="jobbar">
        <strong>Fase 2 · IA</strong>
        <input
          type="text"
          placeholder="URL YouTube / áudio…"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <button
          type="button"
          className="btn"
          disabled={busy || !!urlBlock}
          title={urlBlock || "Baixa a URL, separa stems (htdemucs) e transcreve a bateria"}
          onClick={() => void runUrl()}
        >
          Processar URL
        </button>
        <label
          className="btn"
          style={{ display: "inline-flex", alignItems: "center", gap: 6, opacity: urlBlock ? 0.5 : 1 }}
          title={urlBlock || "Upload de áudio/vídeo → stems reais"}
        >
          Upload
          <input
            type="file"
            accept="audio/*,video/*"
            hidden
            disabled={!!urlBlock}
            onChange={(e) => void runUpload(e.target.files?.[0] ?? null)}
          />
        </label>
        <button type="button" className="btn primary" disabled={busy} onClick={() => void runFixture()}>
          Carregar fixture
        </button>
        <button
          type="button"
          className={`btn${importOpen ? " active-mode" : ""}`}
          onClick={() => setImportOpen((open) => !open)}
        >
          Importar
        </button>
        <button
          type="button"
          className={`btn${separateOpen ? " active-mode" : ""}`}
          onClick={() => setSeparateOpen((open) => !open)}
        >
          Separar
        </button>
        <span className={`status tone-${jobTone}`}>{jobStatus}</span>
        {urlBlock && (
          <span className="caps-hint" title={urlBlock}>
            · Separação indisponível (can_separate=não) — confira Demucs ou SEPARATION_SERVICE_URL; fixture é botão separado
          </span>
        )}
        {importOpen && (
          <ImportPanel
            onOpen={(song, audio) => void openImported(song, audio)}
            onExport={(song) => downloadSong(chart && sameChart(chart, song) ? chart : song)}
          />
        )}
        {separateOpen && (
          <SeparatePanel
            context={() => engine.clock.ensure()}
            onReady={(result, keepFour) => void onSeparated(result, keepFour)}
          />
        )}
      </div>

      <div className={`mixerbar${stemsReady ? "" : " muted-bar"}`} aria-label="Mixer de stems">
        <strong>Mixer</strong>
        <span className="mixer-hint">
          {audioError && (
          <span className="transcription-note" role="alert">
            {audioError}
          </span>
        )}
        {separated
            ? "Separação local — sem bateria no volume cheio; a bateria original começa muda. O metrônomo foi desligado."
            : stemsReady && activeStems?.length === 1
              ? "Áudio do chart no relógio. O metrônomo foi desligado."
              : stemsReady
                ? "Stems no AudioContext — Ouvir/Solo ativos (acompanhamento ligado; bateria guia opcional)"
                : "Carregue um score com stems (URL/upload + Demucs ou fixture) para misturar"}
        </span>
        {transcriptionProvisional && (
          <span className="transcription-note" role="status">
            {TRANSCRIPTION_PROVISIONAL_NOTE_PT}
          </span>
        )}
        {separated && (
          <label className="stem-toggle">
            Volume da bateria{" "}
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(drumsVolume * 100)}
              onChange={(event) => {
                const volume = Number(event.target.value) / 100;
                setDrumsVolume(volume);
                engine.setStemVolume("drums", volume);
                engine.setStemMuted("drums", volume <= 0);
                setStemMute((state) => ({ ...state, drums: volume <= 0 }));
              }}
            />
            <span className="val">{Math.round(drumsVolume * 100)}</span>
          </label>
        )}
        {separated && (
          <label className="stem-toggle">
            <input
              type="checkbox"
              checked={fullMixOn}
              onChange={(event) => {
                const on = event.target.checked;
                setFullMixOn(on);
                engine.setFullMix(on);
              }}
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
                disabled={!stemsReady || fullMixOn}
                onChange={() => toggleStemMute(id)}
              />{" "}
              Ouvir
            </label>
            <button
              type="button"
              className={`btn stem-solo${stemSolo === id ? " active-mode" : ""}`}
              disabled={!stemsReady || fullMixOn}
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
    </div>
  );
}
