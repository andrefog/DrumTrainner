import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { bandChoices, initialMixRoute, stemGains, withBand, type MixRoute } from "../audio/mixRouting";
import { scoreHasMixerAudio } from "../audio/StemMixer";
import type { StartMode } from "../audio/leadIn";
import { chartNoteTimesSec, estimateOffset, formatOffsetMs, tapSyncOffsetMs } from "../audio/sync";
import { GameEngine } from "../engine/GameEngine";
import { browserChartImport } from "../import/ChartImport";
import { isSeparateStemAudio } from "../import/playback";
import { PIECE_ORDER } from "../pieces/mapping";
import { scoreById } from "../score/catalog";
import { AudioDesk } from "../separate/AudioDesk";
import { applyOffset, shellSong, withStemRefs } from "../separate/songAudio";
import type { ReadySeparation } from "../separate/run";
import type { Song } from "../song/types";
import type { PieceId, ScoreAudio, StemId, VisualMode } from "../types/score";
import { clearLoop, emptyLoop, type LoopMarks } from "../train/loop";
import { emptyHud } from "./emptyHud";

/** Session state for the trainer shell. The screen components only render what this returns. */
export function useTrainer() {
  const engine = useMemo(() => new GameEngine(), []);
  const gameRef = useRef<HTMLCanvasElement>(null);
  const upperRef = useRef<HTMLCanvasElement>(null);
  const [hud, setHud] = useState(emptyHud);
  const [presetId, setPresetId] = useState("groove_verso");
  const [bpm, setBpm] = useState(100);
  const [latency, setLatency] = useState(0);
  const [zoom, setZoom] = useState(1.2);
  const [mode, setMode] = useState<VisualMode>("rockband");
  const [metronome, setMetronome] = useState(true);
  const [hitSound, setHitSound] = useState(true);
  const [guide, setGuide] = useState(false);
  const [coloredNotes, setColoredNotes] = useState(true);
  const [importer] = useState(() => browserChartImport());
  const [desk] = useState(() => new AudioDesk());
  const [rev, setRev] = useState(0);
  const bump = useCallback(() => setRev((n) => n + 1), []);
  const [route, setRoute] = useState(initialMixRoute);
  const routeRef = useRef(route);
  const [bandOpen, setBandOpen] = useState(false);
  const [startMode, setStartMode] = useState<StartMode>("silence");
  const [stemsReady, setStemsReady] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [separateOpen, setSeparateOpen] = useState(false);
  const [chart, setChart] = useState<Song | null>(null);
  const [playback, setPlayback] = useState<ScoreAudio | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [separated, setSeparated] = useState(false);
  const [fullMixReady, setFullMixReady] = useState(false);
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
  const [kitWarning, setKitWarning] = useState(false);
  const [backingName, setBackingName] = useState("");
  const [solo, setSolo] = useState<StemId | null>(null);
  const stemsReadyRef = useRef(false);
  stemsReadyRef.current = stemsReady;
  const [midiOpen, setMidiOpen] = useState(false);
  const [dismissedSummary, setDismissedSummary] = useState(0);
  const openSummary = hud.summary && hud.summarySeq !== dismissedSummary ? hud.summary : null;

  useEffect(() => {
    if (!gameRef.current || !upperRef.current) return;
    engine.start(gameRef.current, upperRef.current);
    const unsub = engine.subscribe((snap) => setHud(snap));
    const soft = window.setInterval(() => setHud(engine.snapshot()), 250);
    engine.setCountInStyle("classic");
    engine.setActivePieces(PIECE_ORDER);
    return () => {
      unsub();
      clearInterval(soft);
      engine.stopLoop();
    };
  }, [engine]);

  function quietClick() {
    engine.clock.setMetronome(false);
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

  const applyPieces = useCallback((next: PieceId[]) => {
    setActivePieces(next);
    engine.setActivePieces(next);
    setKitWarning(engine.syncAudible(next, stemsReadyRef.current).warn);
  }, [engine]);

  function resetRoute() {
    const next = initialMixRoute();
    routeRef.current = next;
    setRoute(next);
    pushRoute(next, null);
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

  function updateRoute(change: (route: MixRoute) => MixRoute) {
    const prev = routeRef.current;
    const next = change(prev);
    routeRef.current = next;
    setRoute(next);
    pushRoute(next, prev);
    bump();
  }

  function commitOffset(ms: number, song: Song | null = chart): number {
    const nextMs = desk.adoptOffset(ms);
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

  async function openImported(song: Song, playback: ScoreAudio) {
    desk.noteChartAudio(song.audio?.mix ?? "");
    desk.adoptOffset(song.offsetMs);
    setPlayback(playback);
    setPresetId("");
    resetPracticeLoop();
    resetRoute();
    setBpm(Math.round(song.tempo[0]?.bpm ?? 120));
    const audible = scoreHasMixerAudio(playback);
    const stemPack = isSeparateStemAudio(playback);
    setChart(song);
    setSeparated(stemPack);
    setFullMixReady(false);
    setActiveStems(null);
    setAudioError("");
    setStemsReady(false);
    bump();
    try {
      await engine.loadImportedSong(song, playback);
      const err = engine.stems.playbackError;
      const has = engine.hasStems();
      setStemsReady(has);
      stemsReadyRef.current = has;
      engine.syncAudible(activePieces, has);
      setActiveStems(has ? engine.loadedStemIds() : null);
      setFullMixReady(engine.hasFullMix());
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

  async function onSeparated(result: ReadySeparation, keepFour: boolean) {
    const next = chart ? withStemRefs(chart, result.fileName) : shellSong(result.fileName);
    setPlayback(null);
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
    setFullMixReady(engine.hasFullMix());
    resetRoute();
    setStemsReady(true);
    setActiveStems(engine.loadedStemIds());
    bump();
    if (next.notes.length > 0) await runAutoSync(next);
    engine.armLeadIn();
    bump();
  }

  async function onPlay() {
    const err = await engine.togglePlay();
    setAudioError(err ?? "");
  }

  function openEditor() {
    setImportOpen(false);
    setSeparateOpen(false);
    setMidiOpen(false);
    if (hud.playing || hud.countIn) void engine.togglePlay();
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
      setFullMixReady(false);
      setActiveStems(null);
      setStemsReady(false);
      desk.clearLoadedAudio();
      resetRoute();
      setPlayback(null);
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

  function selectPreset(id: string) {
    setPresetId(id);
    if (!id) return;
    setChart(null);
    setPlayback(null);
    setSeparated(false);
    setFullMixReady(false);
    setActiveStems(null);
    setStemsReady(false);
    stemsReadyRef.current = false;
    setBackingName("");
    setKitWarning(false);
    desk.clearLoadedAudio();
    resetPracticeLoop();
    resetRoute();
    void engine.loadPreset(id);
    const score = scoreById(id);
    if (score) setBpm(score.bpm);
    engine.syncAudible(activePieces, false);
  }

  async function loadBacking(file: File) {
    setAudioError("");
    try {
      const ctx = engine.clock.ensure();
      const buffer = await ctx.decodeAudioData((await file.arrayBuffer()).slice(0));
      engine.stems.loadUserBacking(buffer, file.name);
      setBackingName(file.name);
      setActiveStems(engine.loadedStemIds());
      stemsReadyRef.current = true;
      setStemsReady(true);
      quietClick();
      setKitWarning(engine.syncAudible(activePieces, true).warn);
      updateRoute((current) => withBand(current, "other", true));
    } catch (caught) {
      setAudioError(caught instanceof Error ? caught.message : "Não consegui abrir esse áudio.");
    }
  }

  function applyGuide(on: boolean) {
    setGuide(on);
    engine.clock.setGuide(on);
    engine.syncAudible(activePieces, stemsReadyRef.current);
  }

  function toggleSolo(id: StemId) {
    const next = solo === id ? null : id;
    setSolo(next);
    engine.setStemSolo(next);
  }

  async function testAudio() {
    const err = await engine.testAudio();
    setAudioError(err ?? "");
  }

  function noteOffset(ms: number) {
    const nextMs = commitOffset(ms);
    setSyncNote(`Offset ${formatOffsetMs(nextMs)}.`);
  }

  return {
    engine,
    gameRef,
    upperRef,
    hud,
    presetId,
    setPresetId,
    bpm,
    setBpm,
    latency,
    setLatency,
    zoom,
    setZoom,
    mode,
    setMode,
    metronome,
    setMetronome,
    hitSound,
    setHitSound,
    guide,
    setGuide,
    coloredNotes,
    setColoredNotes,
    desk,
    importer,
    bump,
    route,
    bandOpen,
    setBandOpen,
    startMode,
    setStartMode,
    stemsReady,
    importOpen,
    setImportOpen,
    separateOpen,
    setSeparateOpen,
    chart,
    setChart,
    playback,
    editorOpen,
    setEditorOpen,
    separated,
    fullMixReady,
    audioError,
    syncNote,
    setSyncNote,
    activeStems,
    speed,
    setSpeed,
    countIn,
    setCountIn,
    countInOnLoop,
    setCountInOnLoop,
    loop,
    loopError,
    setLoopError,
    activePieces,
    piecesOpen,
    setPiecesOpen,
    kitWarning,
    setKitWarning,
    backingName,
    solo,
    toggleSolo,
    loadBacking,
    applyGuide,
    testAudio,
    midiOpen,
    setMidiOpen,
    openSummary,
    setDismissedSummary,
    choices: bandChoices(separated, activeStems ?? []),
    hasDrums: separated && (activeStems?.includes("drums") ?? false),
    selectPreset,
    onPlay,
    openEditor,
    shiftOffset,
    commitOffset,
    tapFirstHit,
    runAutoSync,
    updateRoute,
    noteOffset,
    openImported,
    onSeparated,
    testEdited,
    resetPracticeLoop,
    resetRoute,
    applyLoop,
    applyPieces,
  };
}

export type Trainer = ReturnType<typeof useTrainer>;
