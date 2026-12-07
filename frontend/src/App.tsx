import { useEffect, useMemo, useRef, useState } from "react";
import {
  createFixtureJob,
  createUploadJob,
  createUrlJob,
  formatJobDoneMessage,
  getJob,
  getJobScore,
  listCapabilities,
  urlProcessingBlocked,
  type Capabilities,
} from "./api/client";
import { GameEngine, type HudSnapshot } from "./engine/GameEngine";
import { PIECE_ORDER, PIECES } from "./pieces/mapping";
import { PRESETS } from "./score/presets";
import type { VisualMode } from "./types/score";
import "./styles/app.css";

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
        setJobStatus(
          `Backend OK · Demucs ${c.demucs ? "sim" : "não"} · yt-dlp ${c.yt_dlp ? "sim" : "não"} · ffmpeg ${c.ffmpeg ? "sim" : "não"} · fixture pronto` +
            (block ? ` · ${block}` : ""),
        );
      })
      .catch(() => {
        setJobTone("warn");
        setJobStatus("Backend offline — presets locais ainda funcionam");
      });
    return () => {
      unsub();
      clearInterval(soft);
      engine.stopLoop();
    };
  }, [engine]);

  async function pollJob(id: string) {
    for (let i = 0; i < 180; i++) {
      const st = await getJob(id);
      setJobTone("info");
      setJobStatus(`Job ${id.slice(0, 8)} · ${st.status} · ${st.stage} (${Math.round(st.progress * 100)}%)`);
      if (st.status === "done") {
        const score = await getJobScore(id);
        engine.loadScore(score);
        setBpm(score.bpm);
        setPresetId("");
        const msg = formatJobDoneMessage(st, score.title);
        if (st.mode === "fixture_fallback" || st.warning) {
          setJobTone(st.mode === "demucs" ? "ok" : "warn");
        } else if (st.mode === "demucs" || st.mode === "fixture") {
          setJobTone("ok");
        } else {
          setJobTone("warn");
        }
        setJobStatus(msg);
        return;
      }
      if (st.status === "error") {
        setJobTone("err");
        setJobStatus(`Falha: ${st.error || "erro no pipeline"} — nenhum score carregado`);
        return;
      }
      await new Promise((r) => setTimeout(r, 1000));
    }
    setJobTone("err");
    setJobStatus("Timeout aguardando job");
  }

  async function runFixture() {
    setBusy(true);
    setJobTone("info");
    try {
      const job = await createFixtureJob();
      await pollJob(job.id);
    } catch (e) {
      setJobTone("err");
      setJobStatus(`Falha fixture: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  }

  async function runUrl() {
    if (!url.trim()) return;
    setBusy(true);
    setJobTone("info");
    if (urlBlock) {
      setJobTone("warn");
      setJobStatus(`${urlBlock} Iniciando mesmo assim…`);
    }
    try {
      const job = await createUrlJob(url.trim());
      await pollJob(job.id);
    } catch (e) {
      setJobTone("err");
      setJobStatus(`Falha URL: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  }

  async function runUpload(file: File | null) {
    if (!file) return;
    setBusy(true);
    setJobTone("info");
    try {
      const job = await createUploadJob(file);
      await pollJob(job.id);
    } catch (e) {
      setJobTone("err");
      setJobStatus(`Falha upload: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div id="app">
      <header className="topbar">
        <div className="brand">DrumTrainner</div>
        <button type="button" className="btn primary" onClick={() => engine.togglePlay()}>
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
                engine.loadPreset(id);
                setBpm(PRESETS[id].bpm);
              }
            }}
          >
            <option value="">— score do backend —</option>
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
            min={45}
            max={180}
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
          disabled={busy}
          title={urlBlock || "Baixa a URL e gera score (Demucs se disponível)"}
          onClick={() => void runUrl()}
        >
          Processar URL
        </button>
        <label className="btn" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          Upload
          <input
            type="file"
            accept="audio/*,video/*"
            hidden
            onChange={(e) => void runUpload(e.target.files?.[0] ?? null)}
          />
        </label>
        <button type="button" className="btn primary" disabled={busy} onClick={() => void runFixture()}>
          Carregar fixture
        </button>
        <span className={`status tone-${jobTone}`}>{jobStatus}</span>
        {caps && (!caps.demucs || !caps.ffmpeg || !caps.yt_dlp) && (
          <span className="caps-hint" title="Instale as ferramentas faltantes para o pipeline real">
            ·{" "}
            {[
              !caps.demucs ? "Demucs ausente" : null,
              !caps.ffmpeg ? "ffmpeg ausente" : null,
              !caps.yt_dlp ? "yt-dlp ausente" : null,
            ]
              .filter(Boolean)
              .join(" · ")}{" "}
            → URL usa fixture/parcial
          </span>
        )}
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
