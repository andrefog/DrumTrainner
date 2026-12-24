import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { GameEngine } from "../engine/GameEngine";
import { DEFAULT_COLORS, type PieceColors } from "../pieces/colors";
import { SheetView } from "../ui/SheetView";
import { ThemeBackdrop } from "../theme/ThemeBackdrop";
import { useTheme } from "../theme/useTheme";
import {
  BackIcon,
  DuplicateIcon,
  EraserIcon,
  ExportIcon,
  GamepadIcon,
  GlobeIcon,
  LockIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  RecordIcon,
  RedoIcon,
  SaveIcon,
  SoundIcon,
  StopIcon,
  TrashIcon,
  UndoIcon,
} from "../ui/toolIcons";
import { LoopIcon, MetronomeIcon, NoteIcon, SpeakerOffIcon } from "../ui/transportIcons";
import type { PieceId } from "../types/score";
import { chartPlaybackAudio, chartToScore } from "./chartConvert";
import { downloadChart, resolveChartAudioUrl } from "./chartIo";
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
import {
  createEditorBaseline,
  decideEditorBackAction,
  isEditorDirty,
  resolveSessionBaseline,
  resolveUnsavedLeaveChoice,
  type EditorSavedBaseline,
  type UnsavedLeaveChoice,
} from "./editorReturn";
import { CopyWarningBadge } from "./CopyWarningBadge";
import { StudioPreview, nextStudioLoopMode, type StudioLoopMode } from "./playback";
import { quantizeRecordedHits, type RecordedHit } from "./recording";
import { forkBannerText, type EditorSession } from "./session";
import { barAtAbsoluteBeat, beatsForBar, bpmForBar, meterForBar, stepsForBar, subdivisionForBar } from "./timing";
import { UnsavedChangesModal } from "./UnsavedChangesModal";
import {
  MAX_BPM,
  METER_PRESETS,
  MIN_BPM,
  SECTION_PRESETS,
  STUDIO_VOICES,
  VOICE_LABELS,
  chartBarCount,
  cloneChart,
  type SongChart,
  type SongVisibility,
  type StudioVoiceId,
} from "./types";

function resolvePendingBpmChart(chart: SongChart, bar: number, bpmDraft: string): SongChart {
  const trimmed = bpmDraft.trim();
  if (!trimmed) return chart;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) return chart;
  const clamped = Math.max(MIN_BPM, Math.min(MAX_BPM, Math.round(parsed)));
  if (clamped === bpmForBar(chart, bar)) return chart;
  return setBarBpm(chart, bar, clamped);
}

type Tool = "note" | "hand" | "flam";

export type EditorPlayInGameRequest = {
  chart: SongChart;
  session: EditorSession;
  dirty: boolean;
};

type Props = {
  session: EditorSession;
  experienceMode?: "kids" | "adult";
  engine?: GameEngine;
  colors?: PieceColors;
  colored?: boolean;
  onColored?: (next: boolean) => void;
  onClose: () => void;
  onSave: (session: EditorSession) => Promise<EditorSession | void>;
  onPlayInGame: (request: EditorPlayInGameRequest) => void;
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
  const initialBar = Math.max(
    0,
    Math.min(chartBarCount(session.chart) - 1, Math.floor(session.initialBar ?? 0)),
  );
  const [history, setHistory] = useState<EditorHistory>(() => seedEditorHistory(session.chart));
  const [bar, setBar] = useState(initialBar);
  const [visibility, setVisibility] = useState<SongVisibility>(session.visibility);
  const [savedBaseline, setSavedBaseline] = useState<EditorSavedBaseline>(() => resolveSessionBaseline(session));
  const [leavePromptOpen, setLeavePromptOpen] = useState(false);
  const [sectionName, setSectionName] = useState(
    () =>
      session.chart.sections.find((sec) => initialBar >= sec.startBar && initialBar <= sec.endBar)?.name ??
      session.chart.sections[0]?.name ??
      "Intro",
  );
  const [dynamicsBrush, setDynamicsBrush] = useState(false);
  const [tool, setTool] = useState<Tool>("note");
  const [loopMode, setLoopMode] = useState<StudioLoopMode>("off");
  const [metronome, setMetronome] = useState(true);
  const [countIn, setCountIn] = useState(true);
  const [hearAudio, setHearAudio] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [recording, setRecording] = useState(false);
  const [playheadBeat, setPlayheadBeat] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const previewRef = useRef<StudioPreview | null>(null);
  const staffRef = useRef<HTMLDivElement | null>(null);
  const [previewClock, setPreviewClock] = useState<StudioPreview["clock"] | null>(null);
  const recordedRef = useRef<RecordedHit[]>([]);
  const recordStartBarRef = useRef(0);
  const longPressRef = useRef<number | null>(null);
  const skipClickRef = useRef(false);
  const chart = history.present;
  const bars = chartBarCount(chart);
  const activeBar = Math.min(bar, Math.max(0, bars - 1));
  const activeBarBpm = bpmForBar(chart, activeBar);
  const [bpmDraftState, setBpmDraftState] = useState<{ bar: number; baseBpm: number; raw: string } | null>(null);
  const bpmDraft =
    bpmDraftState && bpmDraftState.bar === activeBar && bpmDraftState.baseBpm === activeBarBpm
      ? bpmDraftState.raw
      : String(activeBarBpm);
  const steps = stepsForBar(chart, activeBar);
  const beats = beatsForBar(chart, activeBar);
  const meter = meterForBar(chart, activeBar);
  const banner = forkBannerText(session);
  const hasTempoChanges = Boolean(chart.tempos && chart.tempos.length > 0);
  const hasBackingAudio = useMemo(() => {
    const audio = chartPlaybackAudio(chart);
    return resolveChartAudioUrl(audio.backing) != null;
  }, [chart]);
  const score = useMemo(() => chartToScore(chart), [chart]);
  const playingBar = playing && playheadBeat != null ? barAtAbsoluteBeat(chart, playheadBeat) : null;
  const subdivision = subdivisionForBar(chart, activeBar);
  const beatGroup = subdivision === "triplet" ? 3 : 4;

  const commit = useCallback((next: SongChart) => {
    setError("");
    setHistory((current) => commitChart(current, next));
  }, []);

  const handleSave = useCallback(async (): Promise<boolean> => {
    if (saving) return false;
    const chartToSave = resolvePendingBpmChart(chart, activeBar, bpmDraft);
    if (chartToSave !== chart) {
      commit(chartToSave);
    }
    const sessionToSave: EditorSession = {
      ...session,
      chart: chartToSave,
      visibility,
      savedBaseline,
    };
    setSaving(true);
    setError("");
    try {
      const savedSession = await onSave(sessionToSave);
      const nextChart = savedSession ? cloneChart(savedSession.chart) : chartToSave;
      const nextVisibility = savedSession ? savedSession.visibility : visibility;
      setHistory((current) => ({ ...current, present: nextChart }));
      setVisibility(nextVisibility);
      setBpmDraftState(null);
      setSavedBaseline(createEditorBaseline(nextChart, nextVisibility));
      return true;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível salvar a música.");
      return false;
    } finally {
      setSaving(false);
    }
  }, [activeBar, bpmDraft, chart, commit, onSave, savedBaseline, saving, session, visibility]);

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
    preview.setHearAudio(hearAudio);
    preview.setLoopMode(loopMode, activeBar);
    void preview.loadChart(chart);
  }, [chart, metronome, hearAudio, loopMode, activeBar]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const meta = event.ctrlKey || event.metaKey;
      if (!meta) return;
      const lower = event.key.toLowerCase();
      if (lower === "s") {
        event.preventDefault();
        void handleSave();
      } else if (lower === "z" && !event.shiftKey) {
        event.preventDefault();
        setHistory((current) => undoChart(current));
      } else if (lower === "y" || (lower === "z" && event.shiftKey)) {
        event.preventDefault();
        setHistory((current) => redoChart(current));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleSave]);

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

  function handleBack() {
    const effectiveChart = resolvePendingBpmChart(chart, activeBar, bpmDraft);
    if (effectiveChart !== chart) commit(effectiveChart);
    const action = decideEditorBackAction(isEditorDirty(savedBaseline, effectiveChart, visibility));
    if (action === "close") {
      onClose();
      return;
    }
    setLeavePromptOpen(true);
  }

  function handleLeaveChoice(choice: UnsavedLeaveChoice) {
    void resolveUnsavedLeaveChoice(choice, {
      save: handleSave,
      close: onClose,
      dismiss: () => setLeavePromptOpen(false),
    });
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

  function handleTestInGame() {
    const effectiveChart = resolvePendingBpmChart(chart, activeBar, bpmDraft);
    if (effectiveChart !== chart) commit(effectiveChart);
    const dirty = isEditorDirty(savedBaseline, effectiveChart, visibility);
    if (dirty) {
      const proceed = window.confirm("Há alterações não salvas. Testar no jogo mesmo assim? O rascunho será preservado para voltar ao editor.");
      if (!proceed) return;
    }
    onPlayInGame({
      chart: effectiveChart,
      session: { ...session, chart: effectiveChart, visibility, savedBaseline },
      dirty,
    });
  }

  const localBeat = playheadBeat != null ? playheadBeat - (playingBar != null ? scoreBeatStart(chart, playingBar) : 0) : null;
  const playheadStep =
    localBeat != null && playingBar === activeBar ? Math.min(steps - 1, Math.max(0, Math.round((localBeat * steps) / beats))) : -1;
  const previewPlaying = playing && !recording;

  const activeSectionName =
    chart.sections.find((sec) => activeBar >= sec.startBar && activeBar <= sec.endBar)?.name ??
    sectionName;

  useEffect(() => {
    if (initialBar <= 0) return;
    const container = staffRef.current;
    if (!container) return;
    const target = container.querySelector<HTMLElement>(`[data-bar="${initialBar}"]`);
    target?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [initialBar]);

  return (
    <div
      className="studio-screen studio-editor"
      data-screen="studio-editor"
      data-experience-mode={experienceMode}
      data-active-bar={activeBar}
    >
      <ThemeBackdrop theme={theme} variant="gameplay" />
      <header className="studio-top studio-editor-head">
        <button type="button" className="studio-btn studio-icon-btn" aria-label="Voltar" title="Voltar" onClick={handleBack}>
          <BackIcon />
        </button>
        <div className="studio-title-group">
          <input
            className="studio-title-input"
            value={chart.title}
            placeholder="Título"
            title="Título"
            aria-label="Título"
            onChange={(event) => commit(setChartMeta(chart, { title: event.target.value }))}
          />
          {banner ? <CopyWarningBadge message={banner} /> : null}
          {hasTempoChanges ? (
            <span
              className="studio-tempo-notice"
              role="status"
              title={`Esta música possui mudanças de andamento (compasso ${activeBar + 1}: ${activeBarBpm} BPM)`}
            >
              ⏱ {activeBarBpm} BPM
            </span>
          ) : null}
        </div>
        <input
          className="studio-artist-input"
          value={chart.artist}
          placeholder="Artista"
          title="Artista"
          aria-label="Artista"
          onChange={(event) => commit(setChartMeta(chart, { artist: event.target.value }))}
        />
        <label className="studio-inline-field">
          <span>BPM</span>
          <input
            className="studio-bpm-input"
            type="number"
            min={MIN_BPM}
            max={MAX_BPM}
            title="BPM"
            aria-label="BPM"
            value={bpmDraft}
            onChange={(event) => {
              const raw = event.target.value;
              const parsed = Number(raw);
              if (raw.trim() !== "" && Number.isFinite(parsed) && parsed >= MIN_BPM && parsed <= MAX_BPM) {
                const rounded = Math.round(parsed);
                setBpmDraftState({ bar: activeBar, baseBpm: rounded, raw });
                commit(setBarBpm(chart, activeBar, rounded));
              } else {
                setBpmDraftState({ bar: activeBar, baseBpm: activeBarBpm, raw });
              }
            }}
            onBlur={() => {
              const resolved = resolvePendingBpmChart(chart, activeBar, bpmDraft);
              if (resolved !== chart) commit(resolved);
              setBpmDraftState(null);
            }}
          />
        </label>
        <label className="studio-inline-field">
          <span>Compasso</span>
          <select
            className="studio-meter-input"
            title="Compasso"
            aria-label="Compasso"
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
        <label className="studio-visibility" title={visibility === "private" ? "Privado" : "Público"}>
          {visibility === "private" ? <LockIcon /> : <GlobeIcon />}
          <input
            type="checkbox"
            checked={visibility === "private"}
            aria-label="Privado"
            title="Privado"
            onChange={(event) => {
              setError("");
              setVisibility(event.target.checked ? "private" : "public");
            }}
          />
          <span>{visibility === "private" ? "Privado" : "Público"}</span>
        </label>
      </header>

      {error ? <p className="studio-error" role="alert">{error}</p> : null}

      <div className="studio-toolbar flex flex-wrap items-center gap-1.5" role="toolbar" aria-label="Ações do editor">
        <div className="studio-toolbar-group" role="group" aria-label="Transporte">
          <button
            type="button"
            className="studio-btn studio-icon-btn"
            aria-label={previewPlaying ? "Pausar" : "Tocar"}
            title={previewPlaying ? "Pausar" : "Tocar"}
            aria-pressed={previewPlaying}
            onClick={() => void togglePlay()}
          >
            {previewPlaying ? <PauseIcon /> : <PlayIcon />}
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
          <button type="button" className={`studio-btn${countIn ? " is-on" : ""}`} aria-pressed={countIn} onClick={() => setCountIn((value) => !value)}>
            Contagem
          </button>
          <button
            type="button"
            className={`studio-btn studio-icon-btn studio-loop-btn${loopMode !== "off" ? " is-on" : ""}${loopMode === "bar" ? " is-loop-one" : ""}`}
            data-loop-mode={loopMode}
            aria-label={
              loopMode === "off"
                ? "Loop desligado (clique para repetir o groove inteiro)"
                : loopMode === "all"
                  ? "Loop: groove inteiro (clique para repetir 1 compasso)"
                  : "Loop: 1 compasso (clique para desligar)"
            }
            title={
              loopMode === "off"
                ? "Loop desligado"
                : loopMode === "all"
                  ? "Loop: groove inteiro"
                  : "Loop: 1 compasso"
            }
            aria-pressed={loopMode !== "off"}
            onClick={() => setLoopMode((current) => nextStudioLoopMode(current))}
          >
            <LoopIcon size={18} />
            {loopMode === "bar" ? (
              <span className="studio-loop-badge" aria-hidden="true">
                1
              </span>
            ) : null}
          </button>
          <button
            type="button"
            className={`studio-btn studio-icon-btn${hearAudio && hasBackingAudio ? " is-on" : ""}`}
            aria-label="Ouvir áudio"
            title={
              hasBackingAudio
                ? hearAudio
                  ? "Ouvir áudio da música (ligado)"
                  : "Ouvir áudio da música (desligado)"
                : "Esta música não possui faixa de áudio"
            }
            aria-pressed={hearAudio && hasBackingAudio}
            disabled={!hasBackingAudio}
            onClick={() => setHearAudio((value) => !value)}
          >
            {hearAudio && hasBackingAudio ? <SoundIcon /> : <SpeakerOffIcon size={20} />}
          </button>
        </div>

        <span className="studio-toolbar-sep" aria-hidden="true" />

        <div className="studio-toolbar-group" role="group" aria-label="Edição e histórico">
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
          <button type="button" className={`studio-btn${dynamicsBrush ? " is-on" : ""}`} aria-pressed={dynamicsBrush} onClick={() => setDynamicsBrush((value) => !value)}>
            Dinâmica
          </button>
        </div>

        <span className="studio-toolbar-sep" aria-hidden="true" />

        <div className="studio-toolbar-group" role="group" aria-label="Compasso e estrutura">
          <button type="button" className="studio-btn studio-icon-btn" aria-label="Adicionar compasso" title="Adicionar compasso" onClick={() => { commit(addBar(chart, activeBar)); setBar(activeBar + 1); }}>
            <PlusIcon />
          </button>
          <button type="button" className="studio-btn studio-icon-btn" aria-label="Duplicar" title="Duplicar" onClick={() => { commit(duplicateBar(chart, activeBar)); setBar(activeBar + 1); }}>
            <DuplicateIcon />
          </button>
          <button type="button" className="studio-btn studio-icon-btn" aria-label="Excluir compasso" title="Excluir compasso" onClick={() => { commit(removeBar(chart, activeBar)); setBar(Math.max(0, activeBar - (activeBar >= bars - 1 ? 1 : 0))); }}>
            <TrashIcon />
          </button>
          <label className="studio-inline-field studio-compact-pick">
            <span>Subdivisão</span>
            <select
              title="Subdivisão"
              aria-label="Subdivisão"
              value={subdivision}
              onChange={(event) => commit(setBarSubdivision(chart, activeBar, event.target.value === "triplet" ? "triplet" : "sixteenth"))}
            >
              <option value="sixteenth">Semicolcheias</option>
              <option value="triplet">Tercinas</option>
            </select>
          </label>
          <label className="studio-inline-field studio-compact-pick">
            <span>Seção</span>
            <select
              title="Seção"
              aria-label="Seção"
              value={activeSectionName}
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
        </div>

        <span className="studio-toolbar-sep studio-toolbar-sep-end" aria-hidden="true" />

        <div className="studio-toolbar-group is-file-actions" role="group" aria-label="Ações de arquivo">
          <button type="button" className="studio-btn studio-icon-btn" aria-label="Exportar JSON" title="Exportar JSON" onClick={() => downloadChart(chart)}>
            <ExportIcon />
          </button>
          <button type="button" className="studio-btn studio-icon-btn" aria-label="Testar no treino" title="Testar no treino" onClick={handleTestInGame}>
            <GamepadIcon />
          </button>
          <button type="button" className="studio-btn is-primary studio-save-btn" aria-label="Salvar" title="Salvar" disabled={saving} onClick={() => void handleSave()}>
            <SaveIcon />
            <span>{saving ? "Salvando..." : "Salvar"}</span>
          </button>
        </div>
      </div>

      <div className="studio-stage">
        <div className="studio-grid-wrap" role="grid" aria-label="Grade rítmica">
          <div
            className="studio-grid"
            style={{
              gridTemplateColumns: `minmax(92px, 120px) repeat(${steps}, minmax(28px, 1fr))`,
              gridTemplateRows: `minmax(28px, auto) repeat(9, minmax(26px, 1fr))`,
            }}
          >
            <div className="studio-grid-corner">
              <button
                type="button"
                className="studio-btn studio-icon-btn studio-clear-bar"
                aria-label="Limpar notas do compasso"
                title="Limpar notas do compasso"
                onClick={() => commit(clearBar(chart, activeBar))}
              >
                <EraserIcon />
              </button>
            </div>
            {Array.from({ length: steps }, (_, step) => (
              <div key={`h-${step}`} className={`studio-step-head${playheadStep === step ? " is-playhead" : ""}`}>
                {step % beatGroup === 0 ? step / beatGroup + 1 : ""}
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
        <div className="studio-staff" ref={staffRef}>
          <div className="studio-staff-head">
            <span>Partitura</span>
            <button
              type="button"
              className={`studio-btn studio-icon-btn${colored ? " is-on" : ""}`}
              aria-label="Notas coloridas"
              title="Notas coloridas"
              aria-pressed={colored}
              onClick={() => onColored?.(!colored)}
            >
              <NoteIcon size={20} />
            </button>
          </div>
          <SheetView
            score={score}
            form="expanded"
            colored={colored}
            colors={colors}
            enabledPieces={STUDIO_VOICES}
            looping={loopMode !== "off"}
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

      {leavePromptOpen ? (
        <UnsavedChangesModal saving={saving} onChoice={handleLeaveChoice} />
      ) : null}
    </div>
  );
}

function scoreBeatStart(chart: SongChart, bar: number): number {
  let abs = 0;
  for (let index = 0; index < bar; index++) abs += beatsForBar(chart, index);
  return abs;
}
