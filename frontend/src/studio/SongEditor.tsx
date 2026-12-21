import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { GameEngine } from "../engine/GameEngine";
import { DEFAULT_COLORS, type PieceColors } from "../pieces/colors";
import { SheetView } from "../ui/SheetView";
import { ThemeBackdrop } from "../theme/ThemeBackdrop";
import { useTheme } from "../theme/useTheme";
import {
  BackIcon,
  ClearIcon,
  DuplicateIcon,
  ExportIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  RecordIcon,
  RedoIcon,
  SaveIcon,
  StopIcon,
  TrashIcon,
  UndoIcon,
} from "../ui/toolIcons";
import { LoopIcon, MetronomeIcon } from "../ui/transportIcons";
import type { PieceId } from "../types/score";
import { chartToScore } from "./chartConvert";
import { downloadChart } from "./chartIo";
import {
  addBar,
  autoStickChart,
  canRedo,
  canUndo,
  clearBar,
  commitChart,
  cycleManualHand,
  cycleNoteVelocity,
  duplicateBar,
  findNote,
  redoChart,
  removeBar,
  seedEditorHistory,
  setBarBpm,
  setBarMeter,
  setBarSubdivision,
  setChartMeta,
  toggleFlam,
  toggleNote,
  undoChart,
  upsertSection,
  type EditorHistory,
} from "./editorOps";
import { StudioPreview } from "./playback";
import { quantizeRecordedHits, type RecordedHit } from "./recording";
import { forkBannerText, type EditorSession } from "./session";
import { barAtAbsoluteBeat, beatsForBar, meterForBar, stepsForBar, subdivisionForBar } from "./timing";
import {
  METER_PRESETS,
  SECTION_PRESETS,
  STUDIO_VOICES,
  VOICE_LABELS,
  chartBarCount,
  type SongChart,
  type SongVisibility,
  type StudioVoiceId,
} from "./types";

type Tool = "note" | "hand" | "flam";

type Props = {
  session: EditorSession;
  experienceMode?: "kids" | "adult";
  engine?: GameEngine;
  colors?: PieceColors;
  colored?: boolean;
  onColored?: (next: boolean) => void;
  onClose: () => void;
  onSave: (session: EditorSession) => Promise<void>;
  onPlayInGame: (chart: SongChart) => void;
};

export function SongEditor({
  session,
  experienceMode = "adult",
  engine,
  colors = DEFAULT_COLORS,
  colored = true,
  onColored,
  onClose,
  onSave,
  onPlayInGame,
}: Props) {
  const { theme } = useTheme();
  const isKids = experienceMode === "kids";
  const [history, setHistory] = useState<EditorHistory>(() => seedEditorHistory(session.chart));
  const [bar, setBar] = useState(0);
  const [visibility, setVisibility] = useState<SongVisibility>(session.visibility);
  const [sectionName, setSectionName] = useState(session.chart.sections[0]?.name ?? "Intro");
  const [dynamicsBrush, setDynamicsBrush] = useState(false);
  const [tool, setTool] = useState<Tool>("note");
  const [loopBar, setLoopBar] = useState(false);
  const [metronome, setMetronome] = useState(true);
  const [countIn, setCountIn] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [recording, setRecording] = useState(false);
  const [playheadBeat, setPlayheadBeat] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const previewRef = useRef<StudioPreview | null>(null);
  const [previewClock, setPreviewClock] = useState<StudioPreview["clock"] | null>(null);
  const recordedRef = useRef<RecordedHit[]>([]);
  const recordStartBarRef = useRef(0);
  const longPressRef = useRef<number | null>(null);
  const skipClickRef = useRef(false);
  const chart = history.present;
  const bars = chartBarCount(chart);
  const activeBar = Math.min(bar, Math.max(0, bars - 1));
  const steps = stepsForBar(chart, activeBar);
  const beats = beatsForBar(chart, activeBar);
  const meter = meterForBar(chart, activeBar);
  const banner = forkBannerText(session);
  const score = useMemo(() => chartToScore(chart), [chart]);
  const playingBar = playing && playheadBeat != null ? barAtAbsoluteBeat(chart, playheadBeat) : null;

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
    setPreviewClock(preview.clock);
    return () => {
      preview.dispose();
      previewRef.current = null;
      setPreviewClock(null);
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
        setPlayheadBeat(beat);
        setPlaying(true);
        const nextBar = barAtAbsoluteBeat(chart, beat);
        setBar((current) => (current === nextBar ? current : nextBar));
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [chart]);

  useEffect(() => {
    if (!recording || !engine) return;
    const preview = previewRef.current;
    engine.input.setHitInterceptor((piece: PieceId, velocity: number) => {
      if (!preview) return;
      recordedRef.current.push({
        absBeat: preview.beat(),
        piece,
        velocity,
      });
    });
    return () => engine.input.setHitInterceptor(null);
  }, [recording, engine]);

  function paintCell(voice: StudioVoiceId, step: number, dynamics: boolean) {
    if (tool === "hand") {
      commit(cycleManualHand(chart, activeBar, step, voice));
      return;
    }
    if (tool === "flam") {
      commit(toggleFlam(chart, activeBar, step, voice));
      return;
    }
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

  async function toggleRecord() {
    const preview = previewRef.current;
    if (!preview) return;
    if (recording) {
      preview.stop();
      setRecording(false);
      setPlaying(false);
      setPlayheadBeat(null);
      const next = quantizeRecordedHits(chart, recordedRef.current);
      commit(next);
      const firstHit = recordedRef.current[0];
      setBar(firstHit ? barAtAbsoluteBeat(next, firstHit.absBeat) : recordStartBarRef.current);
      recordedRef.current = [];
      return;
    }
    recordedRef.current = [];
    recordStartBarRef.current = activeBar;
    preview.setMetronome(true);
    if (countIn) {
      preview.clock.pausedBeats = Math.max(0, preview.beat());
    }
    const started = await preview.toggle();
    setRecording(started);
    setPlaying(started);
  }

  const localBeat = playheadBeat != null ? playheadBeat - (playingBar != null ? scoreBeatStart(chart, playingBar) : 0) : null;
  const playheadStep =
    localBeat != null && playingBar === activeBar ? Math.min(steps - 1, Math.max(0, Math.round((localBeat * steps) / beats))) : -1;

  return (
    <div className="studio-screen studio-editor" data-screen="studio-editor" data-experience-mode={experienceMode}>
      <ThemeBackdrop theme={theme} variant="gameplay" />
      <header className="studio-top">
        <button type="button" className="studio-btn studio-icon-btn" aria-label="Voltar" title="Voltar" onClick={onClose}>
          <BackIcon />
        </button>
        <h1>{isKids ? "Estúdio" : "Editor / Compositor"}</h1>
      </header>

      {banner ? <p className="studio-banner" role="status">{banner}</p> : null}
      {error ? <p className="studio-error" role="alert">{error}</p> : null}

      <section className="studio-meta" aria-label="Dados da música">
        <label>
          Título
          <input value={chart.title} onChange={(event) => commit(setChartMeta(chart, { title: event.target.value }))} />
        </label>
        <label>
          Artista
          <input value={chart.artist} onChange={(event) => commit(setChartMeta(chart, { artist: event.target.value }))} />
        </label>
        <label>
          BPM
          <input
            type="number"
            min={30}
            max={260}
            value={chart.tempos?.find((item) => item.bar === activeBar)?.bpm ?? chart.bpm}
            onChange={(event) => commit(setBarBpm(chart, activeBar, Number(event.target.value) || 30))}
          />
        </label>
        <label>
          Compasso
          <select
            value={`${meter[0]}/${meter[1]}`}
            onChange={(event) => {
              const [num, den] = event.target.value.split("/").map(Number);
              commit(setBarMeter(chart, activeBar, num || 4, den || 4));
            }}
          >
            {METER_PRESETS.map(([num, den]) => (
              <option key={`${num}/${den}`} value={`${num}/${den}`}>
                {num}/{den}
              </option>
            ))}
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
        <button type="button" className="studio-btn studio-icon-btn" aria-label="Desfazer" title="Desfazer" disabled={!canUndo(history)} onClick={() => setHistory((current) => undoChart(current))}>
          <UndoIcon />
        </button>
        <button type="button" className="studio-btn studio-icon-btn" aria-label="Refazer" title="Refazer" disabled={!canRedo(history)} onClick={() => setHistory((current) => redoChart(current))}>
          <RedoIcon />
        </button>
        <button type="button" className="studio-btn" onClick={() => commit(autoStickChart(chart))}>
          Auto R/L
        </button>
        <button type="button" className={`studio-btn${tool === "hand" ? " is-on" : ""}`} aria-pressed={tool === "hand"} onClick={() => setTool((value) => (value === "hand" ? "note" : "hand"))}>
          Mão R/L
        </button>
        <button type="button" className={`studio-btn${tool === "flam" ? " is-on" : ""}`} aria-pressed={tool === "flam"} onClick={() => setTool((value) => (value === "flam" ? "note" : "flam"))}>
          Flam
        </button>
        <button type="button" className="studio-btn studio-icon-btn" aria-label="Exportar JSON" title="Exportar JSON" onClick={() => downloadChart(chart)}>
          <ExportIcon />
        </button>
        <button type="button" className="studio-btn studio-icon-btn is-primary" aria-label="Salvar" title="Salvar" disabled={saving} onClick={() => void handleSave()}>
          <SaveIcon />
        </button>
        <button type="button" className="studio-btn studio-icon-btn" aria-label="Tocar no Jogo" title="Tocar no Jogo" onClick={() => onPlayInGame(chart)}>
          <PlayIcon />
        </button>
        <button
          type="button"
          className={`studio-btn studio-icon-btn${recording ? " is-on" : ""}`}
          aria-label={recording ? "Parar gravação" : "Gravar"}
          title={recording ? "Parar gravação" : "Gravar"}
          aria-pressed={recording}
          onClick={() => void toggleRecord()}
        >
          {recording ? <StopIcon /> : <RecordIcon />}
        </button>
        <button type="button" className={`studio-btn${countIn ? " is-on" : ""}`} aria-pressed={countIn} onClick={() => setCountIn((value) => !value)}>
          Contagem
        </button>
        <button type="button" className={`studio-btn${dynamicsBrush ? " is-on" : ""}`} aria-pressed={dynamicsBrush} onClick={() => setDynamicsBrush((value) => !value)}>
          Dinâmica
        </button>
        <button type="button" className={`studio-btn${colored ? " is-on" : ""}`} aria-pressed={colored} onClick={() => onColored?.(!colored)}>
          Notas coloridas
        </button>
        <button
          type="button"
          className="studio-btn studio-icon-btn"
          aria-label={playing && !recording ? "Pausar prévia" : "Ouvir prévia"}
          title={playing && !recording ? "Pausar prévia" : "Ouvir prévia"}
          onClick={() => void togglePlay()}
        >
          {playing && !recording ? <PauseIcon /> : <PlayIcon />}
        </button>
        <button
          type="button"
          className={`studio-btn studio-icon-btn${metronome ? " is-on" : ""}`}
          aria-label="Metrônomo"
          title="Metrônomo"
          aria-pressed={metronome}
          onClick={() => setMetronome((value) => !value)}
        >
          <MetronomeIcon />
        </button>
      </div>

      <section className="studio-bars" aria-label="Compassos e seções">
        <button type="button" className="studio-btn studio-icon-btn" aria-label="Adicionar compasso" title="Adicionar compasso" onClick={() => { commit(addBar(chart, activeBar)); setBar(activeBar + 1); }}>
          <PlusIcon />
        </button>
        <button type="button" className="studio-btn studio-icon-btn" aria-label="Duplicar" title="Duplicar" onClick={() => { commit(duplicateBar(chart, activeBar)); setBar(activeBar + 1); }}>
          <DuplicateIcon />
        </button>
        <button type="button" className="studio-btn studio-icon-btn" aria-label="Limpar" title="Limpar" onClick={() => commit(clearBar(chart, activeBar))}>
          <ClearIcon />
        </button>
        <button type="button" className="studio-btn studio-icon-btn" aria-label="Excluir compasso" title="Excluir compasso" onClick={() => { commit(removeBar(chart, activeBar)); setBar(Math.max(0, activeBar - (activeBar >= bars - 1 ? 1 : 0))); }}>
          <TrashIcon />
        </button>
        <label className="studio-section-pick">
          Subdivisão
          <select
            value={subdivisionForBar(chart, activeBar)}
            onChange={(event) => commit(setBarSubdivision(chart, activeBar, event.target.value === "triplet" ? "triplet" : "sixteenth"))}
          >
            <option value="sixteenth">Semicolcheias</option>
            <option value="triplet">Tercinas</option>
          </select>
        </label>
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
          className={`studio-btn studio-icon-btn${loopBar ? " is-on" : ""}`}
          aria-label={loopBar ? "Loop: este compasso" : "Loop: música toda"}
          title={loopBar ? "Loop: este compasso" : "Loop: música toda"}
          aria-pressed={loopBar}
          onClick={() => setLoopBar((value) => !value)}
        >
          <LoopIcon size={18} />
        </button>
      </section>

      <div className="studio-stage">
        <div className="studio-grid-wrap" role="grid" aria-label="Grade rítmica">
          <div className="studio-grid" style={{ gridTemplateColumns: `minmax(92px, 120px) repeat(${steps}, minmax(28px, 1fr))` }}>
            <div className="studio-grid-corner" />
            {Array.from({ length: steps }, (_, step) => (
              <div key={`h-${step}`} className={`studio-step-head${playheadStep === step ? " is-playhead" : ""}`}>
                {step % (subdivisionForBar(chart, activeBar) === "triplet" ? 3 : 4) === 0
                  ? step / (subdivisionForBar(chart, activeBar) === "triplet" ? 3 : 4) + 1
                  : ""}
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
                      className={`studio-cell${note ? " is-on" : ""}${playheadStep === step ? " is-playhead" : ""}${dyn ? ` is-${dyn}` : ""}${note?.graceHand ? " is-flam" : ""}`}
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
                      {note?.graceHand ? "f" : ""}
                      {note?.hand ?? ""}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
        <div className="studio-staff">
          <SheetView
            score={score}
            form="expanded"
            colored={colored}
            colors={colors}
            enabledPieces={STUDIO_VOICES}
            looping={loopBar}
            clock={previewClock ?? { currentBeat: () => 0, beatsPerBar: beats }}
            selection={{ start: activeBar, end: activeBar }}
            collapseLabel="Partitura"
            experienceMode={experienceMode}
            theme={theme.id}
            showSticking
            embedded
            playingBar={playingBar}
            onForm={() => {}}
            onSelect={(start) => setBar(start)}
            onSeek={(next) => setBar(next)}
            onCollapse={() => {}}
          />
        </div>
      </div>
    </div>
  );
}

function scoreBeatStart(chart: SongChart, bar: number): number {
  let abs = 0;
  for (let index = 0; index < bar; index++) abs += beatsForBar(chart, index);
  return abs;
}
