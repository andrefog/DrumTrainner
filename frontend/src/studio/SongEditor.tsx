import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ThemeBackdrop } from "../theme/ThemeBackdrop";
import { useTheme } from "../theme/useTheme";
import {
  beatsPerBar,
  chartBarCount,
  SECTION_PRESETS,
  stepsPerBar,
  STUDIO_VOICES,
  VOICE_LABELS,
  type SongChart,
  type SongVisibility,
  type StudioVoiceId,
} from "./types";
import {
  addBar,
  autoStickChart,
  canRedo,
  canUndo,
  clearBar,
  commitChart,
  cycleNoteVelocity,
  duplicateBar,
  findNote,
  redoChart,
  removeBar,
  seedEditorHistory,
  setChartMeta,
  toggleNote,
  undoChart,
  upsertSection,
  type EditorHistory,
} from "./editorOps";
import { downloadChart } from "./chartIo";
import { notesForBar } from "./chartConvert";
import { drawStudioStaff } from "./staffPreview";
import { StudioPreview } from "./playback";
import { forkBannerText, type EditorSession } from "./session";

type Props = {
  session: EditorSession;
  experienceMode?: "kids" | "adult";
  onClose: () => void;
  onSave: (session: EditorSession) => Promise<void>;
  onPlayInGame: (chart: SongChart) => void;
};

export function SongEditor({ session, experienceMode = "adult", onClose, onSave, onPlayInGame }: Props) {
  const { theme } = useTheme();
  const isKids = experienceMode === "kids";
  const [history, setHistory] = useState<EditorHistory>(() => seedEditorHistory(session.chart));
  const [bar, setBar] = useState(0);
  const [visibility, setVisibility] = useState<SongVisibility>(session.visibility);
  const [sectionName, setSectionName] = useState(session.chart.sections[0]?.name ?? "Intro");
  const [dynamicsBrush, setDynamicsBrush] = useState(false);
  const [loopBar, setLoopBar] = useState(false);
  const [metronome, setMetronome] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [playheadBeat, setPlayheadBeat] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const previewRef = useRef<StudioPreview | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const staffWrapRef = useRef<HTMLDivElement | null>(null);
  const longPressRef = useRef<number | null>(null);
  const skipClickRef = useRef(false);
  const chart = history.present;
  const bars = chartBarCount(chart);
  const steps = stepsPerBar(chart.timeSignature);
  const beats = beatsPerBar(chart.timeSignature);
  const banner = forkBannerText(session);
  const activeBar = Math.min(bar, Math.max(0, bars - 1));

  const currentSession = useMemo<EditorSession>(
    () => ({ ...session, chart, visibility }),
    [session, chart, visibility],
  );

  const commit = useCallback((next: SongChart) => {
    setHistory((current) => commitChart(current, next));
  }, []);

  useEffect(() => {
    const preview = new StudioPreview();
    preview.onEnded = () => {
      setPlaying(false);
      setPlayheadBeat(null);
    };
    previewRef.current = preview;
    return () => {
      preview.dispose();
      previewRef.current = null;
    };
  }, []);

  useEffect(() => {
    const preview = previewRef.current;
    if (!preview) return;
    preview.setMetronome(metronome);
    preview.setLoopBar(loopBar ? activeBar : null);
    void preview.loadChart(chart);
  }, [chart, metronome, loopBar, activeBar]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const meta = event.ctrlKey || event.metaKey;
      if (!meta) return;
      if (event.key.toLowerCase() === "z" && !event.shiftKey) {
        event.preventDefault();
        setHistory((current) => undoChart(current));
      } else if (event.key.toLowerCase() === "y" || (event.key.toLowerCase() === "z" && event.shiftKey)) {
        event.preventDefault();
        setHistory((current) => redoChart(current));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    let frame = 0;
    const tick = () => {
      const preview = previewRef.current;
      if (preview && preview.clock.playing && !preview.clock.paused) {
        const beat = preview.beat();
        setPlayheadBeat(beat - activeBar * beats);
        setPlaying(true);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [activeBar, beats]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = staffWrapRef.current;
    if (!canvas || !wrap) return;
    const width = Math.max(280, wrap.clientWidth);
    const height = Math.max(isKids ? 168 : 156, wrap.clientHeight || 0);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const localPlayhead =
      playheadBeat != null && playheadBeat >= 0 && playheadBeat <= beats ? playheadBeat : null;
    drawStudioStaff({
      ctx,
      width,
      height,
      notes: notesForBar(chart, activeBar),
      beats,
      theme,
      playheadBeat: localPlayhead,
      showSticking: true,
    });
  }, [chart, activeBar, beats, theme, playheadBeat, isKids]);

  function paintCell(voice: StudioVoiceId, step: number, dynamics: boolean) {
    if (dynamics || dynamicsBrush) commit(cycleNoteVelocity(chart, activeBar, step, voice));
    else commit(toggleNote(chart, activeBar, step, voice));
  }

  async function handleSave() {
    setSaving(true);
    setError("");
    try {
      await onSave(currentSession);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  }

  async function togglePlay() {
    const preview = previewRef.current;
    if (!preview) return;
    const next = await preview.toggle();
    setPlaying(next);
    if (!next) setPlayheadBeat(null);
  }

  const playheadStep =
    playheadBeat != null && playheadBeat >= 0 ? Math.min(steps - 1, Math.floor(playheadBeat * 4)) : -1;

  return (
    <div className="studio-screen studio-editor" data-screen="studio-editor" data-experience-mode={experienceMode}>
      <ThemeBackdrop theme={theme} variant="gameplay" />
      <header className="studio-top">
        <button type="button" className="studio-btn" onClick={onClose}>
          ← Voltar
        </button>
        <h1>{isKids ? "Estúdio" : "Editor / Compositor"}</h1>
      </header>

      {banner ? <p className="studio-banner" role="status">{banner}</p> : null}
      {error ? <p className="studio-error" role="alert">{error}</p> : null}

      <section className="studio-meta" aria-label="Dados da música">
        <label>
          Título
          <input
            value={chart.title}
            onChange={(event) => commit(setChartMeta(chart, { title: event.target.value }))}
          />
        </label>
        <label>
          Artista
          <input
            value={chart.artist}
            onChange={(event) => commit(setChartMeta(chart, { artist: event.target.value }))}
          />
        </label>
        <label>
          BPM
          <input
            type="number"
            min={30}
            max={260}
            value={chart.bpm}
            onChange={(event) => {
              const bpm = Math.max(30, Math.min(260, Number(event.target.value) || 30));
              commit(setChartMeta(chart, { bpm }));
            }}
          />
        </label>
        <label>
          Compasso
          <select
            value={`${chart.timeSignature[0]}/${chart.timeSignature[1]}`}
            onChange={(event) => {
              const [num, den] = event.target.value.split("/").map(Number);
              commit(setChartMeta(chart, { timeSignature: [num || 4, den || 4] }));
            }}
          >
            <option value="4/4">4/4</option>
            <option value="3/4">3/4</option>
            <option value="2/4">2/4</option>
            <option value="6/8">6/8</option>
          </select>
        </label>
        <label>
          Visibilidade
          <select value={visibility} onChange={(event) => setVisibility(event.target.value as SongVisibility)}>
            <option value="private">Privada</option>
            <option value="public">Pública</option>
          </select>
        </label>
      </section>

      <div className="studio-actions" role="toolbar" aria-label="Ações do editor">
        <button type="button" className="studio-btn" disabled={!canUndo(history)} onClick={() => setHistory((current) => undoChart(current))}>
          Desfazer
        </button>
        <button type="button" className="studio-btn" disabled={!canRedo(history)} onClick={() => setHistory((current) => redoChart(current))}>
          Refazer
        </button>
        <button type="button" className="studio-btn" onClick={() => commit(autoStickChart(chart))}>
          Auto R/L
        </button>
        <button type="button" className="studio-btn" onClick={() => downloadChart(chart)}>
          Exportar JSON
        </button>
        <button type="button" className="studio-btn is-primary" disabled={saving} onClick={() => void handleSave()}>
          Salvar
        </button>
        <button type="button" className="studio-btn" onClick={() => onPlayInGame(chart)}>
          Tocar no Jogo
        </button>
        <button type="button" className="studio-btn" disabled title="Em breve" aria-label="Gravar na Bateria (REC) — Em breve">
          Gravar na Bateria (REC)
        </button>
        <button type="button" className={`studio-btn${dynamicsBrush ? " is-on" : ""}`} aria-pressed={dynamicsBrush} onClick={() => setDynamicsBrush((value) => !value)}>
          Dinâmica
        </button>
        <button type="button" className="studio-btn" onClick={() => void togglePlay()}>
          {playing ? "Pausar prévia" : "Ouvir prévia"}
        </button>
        <button type="button" className={`studio-btn${metronome ? " is-on" : ""}`} aria-pressed={metronome} onClick={() => setMetronome((value) => !value)}>
          Metrônomo
        </button>
      </div>

      <section className="studio-bars" aria-label="Compassos e seções">
        <button type="button" className="studio-btn" disabled={activeBar <= 0} onClick={() => setBar(Math.max(0, activeBar - 1))}>
          ←
        </button>
        <strong>
          Compasso {activeBar + 1} / {bars}
        </strong>
        <button type="button" className="studio-btn" disabled={activeBar >= bars - 1} onClick={() => setBar(Math.min(bars - 1, activeBar + 1))}>
          →
        </button>
        <button type="button" className="studio-btn" onClick={() => { commit(addBar(chart, activeBar)); setBar(activeBar + 1); }}>
          + Compasso
        </button>
        <button type="button" className="studio-btn" onClick={() => { commit(duplicateBar(chart, activeBar)); setBar(activeBar + 1); }}>
          Duplicar compasso
        </button>
        <button type="button" className="studio-btn" onClick={() => commit(clearBar(chart, activeBar))}>
          Limpar compasso
        </button>
        <button type="button" className="studio-btn" onClick={() => { commit(removeBar(chart, activeBar)); setBar(Math.max(0, activeBar - (activeBar >= bars - 1 ? 1 : 0))); }}>
          Remover compasso
        </button>
        <label className="studio-section-pick">
          Seção
          <select
            value={sectionName}
            onChange={(event) => {
              setSectionName(event.target.value);
              commit(upsertSection(chart, activeBar, event.target.value));
            }}
          >
            {SECTION_PRESETS.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className={`studio-btn${loopBar ? " is-on" : ""}`}
          aria-pressed={loopBar}
          onClick={() => setLoopBar((value) => !value)}
        >
          {loopBar ? "Loop: este compasso" : "Loop: música toda"}
        </button>
      </section>

      <div className="studio-stage">
        <div className="studio-grid-wrap" role="grid" aria-label="Grade rítmica">
          <div className="studio-grid" style={{ gridTemplateColumns: `minmax(92px, 120px) repeat(${steps}, minmax(28px, 1fr))` }}>
            <div className="studio-grid-corner" />
            {Array.from({ length: steps }, (_, step) => (
              <div
                key={`h-${step}`}
                className={`studio-step-head${step % 4 === 0 ? " is-strong" : ""}${playheadStep === step ? " is-playhead" : ""}`}
              >
                {step % 4 === 0 ? step / 4 + 1 : ""}
              </div>
            ))}
            {STUDIO_VOICES.map((voice) => (
              <div key={voice} className="studio-grid-row" style={{ ["--piece-color" as string]: theme.highway.voices[voice] }}>
                <div className="studio-voice-label">{isKids ? "" : VOICE_LABELS[voice]}<span className="studio-voice-dot" /></div>
                {Array.from({ length: steps }, (_, step) => {
                  const note = findNote(chart, activeBar, step, voice);
                  const dyn = note ? (note.velocity >= 115 ? "forte" : note.velocity <= 70 ? "ghost" : "normal") : "";
                  return (
                    <button
                      key={`${voice}-${step}`}
                      type="button"
                      className={`studio-cell${note ? " is-on" : ""}${step % 4 === 0 ? " is-strong" : ""}${playheadStep === step ? " is-playhead" : ""}${dyn ? ` is-${dyn}` : ""}`}
                      aria-label={`${VOICE_LABELS[voice]} passo ${step + 1}`}
                      aria-pressed={Boolean(note)}
                      onClick={() => {
                        if (skipClickRef.current) {
                          skipClickRef.current = false;
                          return;
                        }
                        paintCell(voice, step, false);
                      }}
                      onContextMenu={(event) => {
                        event.preventDefault();
                        paintCell(voice, step, true);
                      }}
                      onPointerDown={() => {
                        longPressRef.current = window.setTimeout(() => {
                          skipClickRef.current = true;
                          paintCell(voice, step, true);
                        }, 480);
                      }}
                      onPointerUp={() => {
                        if (longPressRef.current != null) window.clearTimeout(longPressRef.current);
                        longPressRef.current = null;
                      }}
                      onPointerLeave={() => {
                        if (longPressRef.current != null) window.clearTimeout(longPressRef.current);
                        longPressRef.current = null;
                      }}
                    >
                      {note?.hand ?? ""}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
        <div className="studio-staff" ref={staffWrapRef}>
          <canvas ref={canvasRef} aria-label="Partitura do compasso atual" />
        </div>
      </div>
    </div>
  );
}
