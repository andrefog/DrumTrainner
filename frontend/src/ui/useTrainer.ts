import { useCallback, useEffect, useRef, useState } from "react";
import { drumBedOf, guideDrumPlan } from "../audio/guideDrums";
import type { InstrumentPart } from "../audio/instrumentParts";
import { bandChoices, initialMixRoute, stemGains, type MixRoute } from "../audio/mixRouting";
import {
  buildMixRows,
  DRUM_TRACK_ID,
  initialTrackMix,
  listenChoices,
  mixForListenMode,
  showTrackList,
  type ListenMode,
  type MixRow,
} from "../audio/mixRows";
import { isAudible, toggleMute as muteTrack, toggleSolo as soloTrack, withMuted, type TrackMix } from "../audio/trackMix";
import { scoreHasMixerAudio } from "../audio/StemMixer";
import type { StartMode } from "../audio/leadIn";
import { chartNoteTimesSec, estimateOffset, formatOffsetMs, tapSyncOffsetMs } from "../audio/sync";
import { GameEngine } from "../engine/GameEngine";
import { browserChartImport } from "../import/ChartImport";
import { presentDifficulties } from "../import/chartChoice";
import type { Difficulty } from "../import/drumMap";
import { fileFromUrl, firstAudioOf, mixFileOf } from "../import/packageAudio";
import { isSeparateStemAudio } from "../import/playback";
import { isFullKit } from "../audio/kitPlayback";
import { PIECE_ORDER } from "../pieces/mapping";
import { scoreById } from "../score/catalog";
import { AudioDesk } from "../separate/AudioDesk";
import { applyOffset, shellSong, withStemRefs } from "../separate/songAudio";
import type { ReadySeparation } from "../separate/run";
import type { Song } from "../song/types";
import type { PieceId, ScoreAudio, StemId, VisualMode } from "../types/score";
import { decideAutoSeparate } from "../separate/autoSeparate";
import { reuseCachedStems } from "../separate/cacheReuse";
import { sha256Hex } from "../separate/hash";
import { readSeparation } from "../separate/idb";
import { clearLoop, emptyLoop, type LoopMarks } from "../train/loop";
import { clampSpeed } from "../train/speed";
import { pieceToggleCue, rememberHeldPieces } from "../train/pieceToggle";
import { resolveSavedTrackMix, type SongPlaybackPrefs } from "../songs/shelf";
import { emptyHud } from "./emptyHud";

const EMPTY_AUDIO = { drums: null, backing: null, other: null, bass: null, vocals: null };

/** Session state for the trainer shell. The screen components only render what this returns. */
export function useTrainer() {
  const [engine] = useState(() => new GameEngine());
  const gameRef = useRef<HTMLCanvasElement>(null);
  const upperRef = useRef<HTMLCanvasElement>(null);
  const [hud, setHud] = useState(emptyHud);
  const [presetId, setPresetId] = useState("groove_verso");
  const [bpm, setBpm] = useState(100);
  const [latency, setLatency] = useState(0);
  const [zoom, setZoom] = useState(1.2);
  const [mode, setMode] = useState<VisualMode>("rockband");
  const [metronome, setMetronome] = useState(false);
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
  const [listenMode, setListenMode] = useState<ListenMode>("none");
  const [mixRows, setMixRows] = useState<MixRow[]>([]);
  const [trackMix, setTrackMix] = useState<TrackMix>({ muted: {}, solo: null });
  const [guideNotice, setGuideNotice] = useState(false);
  const [separateHint, setSeparateHint] = useState("");
  const [difficulties, setDifficulties] = useState<Difficulty[]>([]);
  const [boundPackage, setBoundPackage] = useState(false);
  const stemsReadyRef = useRef(false);
  stemsReadyRef.current = stemsReady;
  const guideRef = useRef(guide);
  guideRef.current = guide;
  const mixRef = useRef(trackMix);
  mixRef.current = trackMix;
  const modeRef = useRef(listenMode);
  modeRef.current = listenMode;
  const rowsRef = useRef(mixRows);
  rowsRef.current = mixRows;
  const partsRef = useRef<InstrumentPart[]>([]);
  const piecesRef = useRef(activePieces);
  piecesRef.current = activePieces;
  const heldOff = useRef(new Set<PieceId>());
  const separatedRef = useRef(separated);
  separatedRef.current = separated;
  const playbackRef = useRef(playback);
  playbackRef.current = playback;
  const chartRef = useRef(chart);
  chartRef.current = chart;
  const sepGen = useRef(0);
  const pendingPrefsRef = useRef<SongPlaybackPrefs | null>(null);
  const songPrefsListenerRef = useRef<((patch: SongPlaybackPrefs) => void) | null>(null);
  const setSongPrefsListener = useCallback((listener: ((patch: SongPlaybackPrefs) => void) | null) => {
    songPrefsListenerRef.current = listener;
  }, []);
  const [midiOpen, setMidiOpen] = useState(false);
  const [dismissedSummary, setDismissedSummary] = useState(0);
  const openSummary = hud.summary && hud.summarySeq !== dismissedSummary ? hud.summary : null;

  useEffect(() => {
    desk.bind(() => bump());
    return () => desk.bind(() => {});
  }, [desk, bump]);

  useEffect(() => {
    if (!gameRef.current || !upperRef.current) return;
    engine.start(gameRef.current, upperRef.current);
    const unsub = engine.subscribe((snap) => setHud(snap));
    return () => {
      unsub();
      engine.stopLoop();
    };
  }, [engine]);

  useEffect(() => {
    engine.clock.setMetronome(metronome);
  }, [engine, metronome]);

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

  function currentBed() {
    const audio = playbackRef.current;
    const hasSong = Boolean(audio && (audio.other || audio.backing || audio.drums || audio.bass || audio.vocals)) || stemsReadyRef.current;
    return drumBedOf(modeRef.current, separatedRef.current, hasSong);
  }

  function pushMix(mix: TrackMix) {
    const rows = rowsRef.current;
    const soloRow = rows.find((row) => row.id === mix.solo);
    const midiSolo = soloRow?.kind === "midi";
    let soloStem: StemId | null = null;
    for (const row of rows) {
      if (!row.stem) continue;
      engine.setStemMuted(row.stem, midiSolo ? true : Boolean(mix.muted[row.id]));
      if (!midiSolo && mix.solo === row.id) soloStem = row.stem;
    }
    engine.setStemSolo(soloStem);
    engine.setInstrumentAudible(new Set(rows.filter((row) => row.kind === "midi" && isAudible(mix, row.id)).map((row) => row.id)));
  }

  function applyListenEngine(mode: ListenMode, mix: TrackMix) {
    const full = separatedRef.current && engine.hasFullMix();
    if (mode === "none") {
      engine.setAudioSilenced(true);
      engine.setFullMix(false);
      return;
    }
    if (mode === "song" && full) {
      engine.setFullMix(true);
      engine.setAudioSilenced(Boolean(mix.muted.song));
      return;
    }
    engine.setFullMix(false);
    engine.setAudioSilenced(false);
  }

  const guidePlanRef = useRef<(on: boolean, mix: TrackMix) => void>(() => {});
  guidePlanRef.current = (on: boolean, mix: TrackMix) => {
    const plan = guideDrumPlan({
      guide: on,
      bed: currentBed(),
      kitSuspended: stemsReadyRef.current && !isFullKit(piecesRef.current),
    });
    pushMix(mix);
    engine.clock.setGuide(plan.midiGuide);
    if (plan.stemMuted != null) {
      engine.setStemMuted("drums", plan.stemMuted);
      if (!plan.stemMuted) engine.setStemVolume("drums", 0.7);
    }
    engine.syncAudible(piecesRef.current, stemsReadyRef.current);
    setGuideNotice(plan.offerSeparation);
  };

  function rowsFor(mode: ListenMode): MixRow[] {
    return buildMixRows({
      mode,
      separated: separatedRef.current,
      stemIds: engine.loadedStemIds(),
      parts: partsRef.current,
      hasChart: (chartRef.current?.notes.length ?? 0) > 0,
    });
  }

  function installRows(mode: ListenMode, mix?: TrackMix): TrackMix {
    const rows = rowsFor(mode);
    const next = mix ?? initialTrackMix(rows, mode);
    rowsRef.current = rows;
    mixRef.current = next;
    setMixRows(rows);
    setTrackMix(next);
    return next;
  }

  function samePackage(song: Song): boolean {
    const result = importer.built();
    if (!result || "error" in result) return false;
    const built = result.built.song;
    if (!built.source?.fileName || built.source.fileName !== song.source?.fileName) return false;
    return built.notes.length === song.notes.length && built.source.trackName === song.source?.trackName && built.source.difficulty === song.source?.difficulty;
  }

  function publishParts(song: Song | null) {
    const session = song && samePackage(song) ? importer.session : null;
    const parts = session ? session.melodic(importer.difficulty, importer.track) : [];
    partsRef.current = parts;
    engine.setInstrumentParts(parts);
    setDifficulties(session ? presentDifficulties(session, importer.track) : []);
    setBoundPackage(Boolean(session));
  }

  const applyPieces = useCallback((next: PieceId[]) => {
    piecesRef.current = next;
    setActivePieces(next);
    engine.setActivePieces(next);
    setKitWarning(engine.syncAudible(next, stemsReadyRef.current).warn);
    guidePlanRef.current(guideRef.current, mixRef.current);
  }, [engine]);

  const commitPieces = useCallback((next: PieceId[]) => {
    const prev = piecesRef.current;
    const cue = pieceToggleCue(prev, next);
    rememberHeldPieces(heldOff.current, prev, next);
    applyPieces(next);
    if (cue?.kind === "preview") engine.synth.hit(cue.piece, null, 100);
    else if (cue?.kind === "mute") engine.synth.muteClick();
  }, [applyPieces, engine]);

  const adoptPieces = useCallback((next: PieceId[]) => {
    heldOff.current.clear();
    applyPieces(next);
  }, [applyPieces]);

  const enableAllPieces = useCallback(() => {
    heldOff.current.clear();
    applyPieces([...PIECE_ORDER]);
  }, [applyPieces]);

  const pieceHeld = useCallback((piece: PieceId) => heldOff.current.has(piece), []);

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

  async function openImported(song: Song, playback: ScoreAudio, savedPrefs?: SongPlaybackPrefs) {
    const gen = ++sepGen.current;
    pendingPrefsRef.current = savedPrefs ?? null;
    desk.cancel();
    desk.noteChartAudio(song.audio?.mix ?? "");
    desk.adoptOffset(song.offsetMs);
    playbackRef.current = playback;
    chartRef.current = song;
    setPlayback(playback);
    setPresetId("");
    resetPracticeLoop();
    resetRoute();
    const initialSpeed = savedPrefs?.speed != null ? clampSpeed(savedPrefs.speed) : 1;
    setSpeed(initialSpeed);
    engine.clock.setPlaybackRate(initialSpeed);
    const defaultBpm = Math.round(song.tempo[0]?.bpm ?? 120);
    setBpm(defaultBpm);
    setSeparateHint("");
    setGuideNotice(false);
    const audible = scoreHasMixerAudio(playback);
    const stemPack = isSeparateStemAudio(playback);
    let mode: ListenMode = stemPack ? "stems" : audible ? "song" : "none";
    if (savedPrefs?.listenMode === "none") mode = "none";
    else if (savedPrefs?.listenMode === "song" && audible) mode = "song";
    else if (savedPrefs?.listenMode === "stems" && stemPack) mode = "stems";
    separatedRef.current = stemPack;
    modeRef.current = mode;
    setChart(song);
    setSeparated(stemPack);
    setListenMode(mode);
    setFullMixReady(false);
    setActiveStems(null);
    setAudioError("");
    setStemsReady(false);
    stemsReadyRef.current = false;
    bump();
    publishParts(song);
    try {
      await engine.loadImportedSong(song, playback);
      const err = engine.stems.playbackError;
      const has = engine.hasStems();
      setStemsReady(has);
      stemsReadyRef.current = has;
      setActiveStems(has ? engine.loadedStemIds() : null);
      setFullMixReady(engine.hasFullMix());
      if (!has && savedPrefs?.bpm != null) {
        setBpm(savedPrefs.bpm);
        engine.setLiveBpm(savedPrefs.bpm);
      }
      const rows = rowsFor(mode);
      const fallbackMix = initialTrackMix(rows, mode);
      const restoredMix = resolveSavedTrackMix(savedPrefs?.trackMix, rows, fallbackMix);
      const mix = installRows(mode, restoredMix);
      if (rows.some((row) => row.id === DRUM_TRACK_ID)) {
        const drumsOn = !mix.muted[DRUM_TRACK_ID];
        guideRef.current = drumsOn;
        setGuide(drumsOn);
      }
      applyListenEngine(mode, mix);
      guidePlanRef.current(guideRef.current, mix);
      if (err) {
        setAudioError(err);
      } else if (has) {
        quietClick();
      } else if (audible) {
        setAudioError("O chart abriu, mas o áudio não foi decodificado. Só o metrônomo vai tocar.");
      }
      if (!stemPack && samePackage(song) && gen === sepGen.current) {
        void maybeAutoSeparate(gen);
      } else {
        pendingPrefsRef.current = null;
      }
    } catch (caught) {
      setAudioError(caught instanceof Error ? caught.message : "Falha ao abrir o chart.");
    }
  }

  async function maybeAutoSeparate(gen: number) {
    const roles = importer.liveAudio.map((file) => file.role);
    const preview = decideAutoSeparate({ training: false, roles, supportOk: desk.support.ok, cached: false });
    if (!preview.run && preview.reason !== "unsupported") return;
    const picked = mixFileOf(importer.liveAudio);
    if (!picked) {
      const decision = decideAutoSeparate({ training: false, roles, supportOk: desk.support.ok, cached: false });
      if (decision.reason === "unsupported") setSeparateHint(desk.support.blocked);
      return;
    }
    let cached = false;
    let file: File;
    try {
      file = await fileFromUrl(picked.url, picked.name);
      const hash = await sha256Hex(await file.arrayBuffer());
      cached = reuseCachedStems(await readSeparation(hash).catch(() => null), true);
    } catch {
      return;
    }
    if (gen !== sepGen.current) return;
    const decision = decideAutoSeparate({ training: false, roles, supportOk: desk.support.ok, cached });
    if (!decision.run) {
      if (decision.reason === "unsupported") setSeparateHint(desk.support.blocked);
      return;
    }
    setSeparateHint("");
    await runSeparation(file, gen);
  }

  async function separateSong() {
    if (desk.phase === "download" || desk.phase === "separate") return;
    const gen = sepGen.current;
    try {
      const picked = desk.file ? null : mixFileOf(importer.liveAudio) ?? firstAudioOf(importer.liveAudio);
      const url = picked?.url ?? playbackRef.current?.other ?? playbackRef.current?.backing ?? "";
      const file = desk.file ?? (url ? await fileFromUrl(url, picked?.name || "audio") : null);
      if (!file) {
        setSeparateHint("Essa música não tem áudio para separar.");
        return;
      }
      if (!desk.support.ok) {
        setSeparateHint(desk.support.blocked);
        return;
      }
      setSeparateHint("");
      await runSeparation(file, gen);
    } catch (caught) {
      setSeparateHint(caught instanceof Error ? caught.message : "Não consegui separar.");
    }
  }

  async function runSeparation(file: File, gen: number) {
    desk.keepFour = true;
    desk.takeFile(file);
    const result = await desk.run(engine.clock.ensure(), { cacheOnly: !desk.support.ok });
    if (!result || gen !== sepGen.current) {
      if (!result && gen === sepGen.current && !desk.support.ok) setSeparateHint(desk.error || desk.support.blocked);
      return;
    }
    engine.setStemMuted("drums", true);
    try {
      await engine.replaceStemsLive({
        sampleRate: result.sampleRate,
        noDrums: result.noDrums,
        drums: result.drums,
        bass: result.bass,
        other: result.other,
        vocals: result.vocals,
        fullMix: result.fullMix,
      });
    } catch (caught) {
      setAudioError(caught instanceof Error ? caught.message : "Falha ao colocar as faixas no player.");
      return;
    }
    if (!engine.hasStems()) {
      setAudioError(engine.stems.playbackError ?? "A separação terminou, mas nenhuma faixa entrou no player.");
      return;
    }
    quietClick();
    separatedRef.current = true;
    setSeparated(true);
    setFullMixReady(engine.hasFullMix());
    setStemsReady(true);
    stemsReadyRef.current = true;
    setActiveStems(engine.loadedStemIds());
    const pending = pendingPrefsRef.current;
    pendingPrefsRef.current = null;
    const mode: ListenMode = pending?.listenMode
      ? pending.listenMode
      : modeRef.current === "none"
        ? "none"
        : "stems";
    modeRef.current = mode;
    setListenMode(mode);
    const rows = rowsFor(mode);
    const fallbackMix = initialTrackMix(rows, mode);
    const mix = installRows(mode, resolveSavedTrackMix(pending?.trackMix, rows, fallbackMix));
    const drumsOn = rows.some((row) => row.id === DRUM_TRACK_ID) ? !mix.muted[DRUM_TRACK_ID] : false;
    guideRef.current = drumsOn;
    setGuide(drumsOn);
    applyListenEngine(mode, mix);
    guidePlanRef.current(drumsOn, mix);
  }

  async function rebuildChart() {
    const song = importer.songForDisk();
    if (!song) return;
    const playing = engine.clock.playing && !engine.clock.paused;
    const place = engine.positionSec();
    chartRef.current = song;
    setChart(song);
    setBpm(Math.round(song.tempo[0]?.bpm ?? 120));
    publishParts(song);
    try {
      if (separatedRef.current && modeRef.current === "stems") {
        await engine.applyEditedChart(song, true);
      } else if (modeRef.current === "none") {
        await engine.loadImportedSong(song, EMPTY_AUDIO);
      } else {
        const nextAudio = importer.playback();
        playbackRef.current = nextAudio;
        setPlayback(nextAudio);
        await engine.loadImportedSong(song, nextAudio);
      }
      const has = engine.hasStems();
      setStemsReady(has);
      stemsReadyRef.current = has;
      setActiveStems(has ? engine.loadedStemIds() : null);
      engine.setLoop(loop);
      engine.seekFile(place, playing);
      if (playing) await engine.clock.play();
      const rows = rowsFor(modeRef.current);
      rowsRef.current = rows;
      setMixRows(rows);
      applyListenEngine(modeRef.current, mixRef.current);
      guidePlanRef.current(guideRef.current, mixRef.current);
      setAudioError(engine.stems.playbackError ?? "");
    } catch (caught) {
      setAudioError(caught instanceof Error ? caught.message : "Falha ao abrir o chart.");
    }
  }

  function chooseDifficulty(id: Difficulty) {
    importer.setDifficulty(id);
    void rebuildChart();
  }

  function chooseTrack(index: number) {
    importer.setTrack(index);
    void rebuildChart();
  }

  function chooseListen(mode: ListenMode) {
    pendingPrefsRef.current = null;
    const rows = rowsFor(mode);
    const mix = withMuted(mixForListenMode(mixRef.current, rows, mode), DRUM_TRACK_ID, !guideRef.current);
    rowsRef.current = rows;
    mixRef.current = mix;
    modeRef.current = mode;
    setListenMode(mode);
    setMixRows(rows);
    setTrackMix(mix);
    applyListenEngine(mode, mix);
    guidePlanRef.current(guideRef.current, mix);
    songPrefsListenerRef.current?.({ listenMode: mode, trackMix: mix });
  }

  function rememberMix(mix: TrackMix) {
    pendingPrefsRef.current = null;
    mixRef.current = mix;
    setTrackMix(mix);
    if (rowsRef.current.some((row) => row.id === DRUM_TRACK_ID)) {
      const drumsOn = !mix.muted[DRUM_TRACK_ID];
      if (drumsOn !== guideRef.current) {
        guideRef.current = drumsOn;
        setGuide(drumsOn);
      }
    }
    applyListenEngine(modeRef.current, mix);
    guidePlanRef.current(guideRef.current, mix);
    songPrefsListenerRef.current?.({ listenMode: modeRef.current, trackMix: mix });
  }

  function toggleTrackMute(id: string) {
    rememberMix(muteTrack(mixRef.current, id));
  }

  function toggleTrackSolo(id: string) {
    rememberMix(soloTrack(mixRef.current, id));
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

  function selectPreset(id: string, savedPrefs?: SongPlaybackPrefs) {
    pendingPrefsRef.current = null;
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
    sepGen.current += 1;
    desk.cancel();
    desk.clearLoadedAudio();
    partsRef.current = [];
    engine.setInstrumentParts([]);
    rowsRef.current = [];
    mixRef.current = { muted: {}, solo: null };
    modeRef.current = "none";
    separatedRef.current = false;
    setMixRows([]);
    setTrackMix({ muted: {}, solo: null });
    setListenMode("none");
    setGuideNotice(false);
    setSeparateHint("");
    setDifficulties([]);
    setBoundPackage(false);
    resetPracticeLoop();
    resetRoute();
    setSpeed(1);
    engine.clock.setPlaybackRate(1);
    const score = scoreById(id);
    const targetBpm = savedPrefs?.bpm ?? score?.bpm ?? 100;
    void engine.loadPreset(id).then(() => {
      if (savedPrefs?.bpm != null) {
        engine.setLiveBpm(savedPrefs.bpm);
      }
    });
    setBpm(targetBpm);
    engine.syncAudible(activePieces, false);
  }

  async function loadBacking(file: File) {
    setAudioError("");
    sepGen.current += 1;
    desk.cancel();
    desk.takeFile(file);
    try {
      const ctx = engine.clock.ensure();
      const buffer = await ctx.decodeAudioData((await file.arrayBuffer()).slice(0));
      engine.stems.loadUserBacking(buffer, file.name);
      setBackingName(file.name);
      separatedRef.current = false;
      modeRef.current = "song";
      setSeparated(false);
      setListenMode("song");
      setActiveStems(engine.loadedStemIds());
      stemsReadyRef.current = true;
      setStemsReady(true);
      setFullMixReady(false);
      quietClick();
      const mix = installRows("song");
      applyListenEngine("song", mix);
      guidePlanRef.current(guideRef.current, mix);
      setKitWarning(engine.syncAudible(piecesRef.current, true).warn);
    } catch (caught) {
      setAudioError(caught instanceof Error ? caught.message : "Não consegui abrir esse áudio.");
    }
  }

  function applyGuide(on: boolean, notify = false) {
    if (notify) pendingPrefsRef.current = null;
    const mix = withMuted(mixRef.current, DRUM_TRACK_ID, !on);
    guideRef.current = on;
    mixRef.current = mix;
    setGuide(on);
    setTrackMix(mix);
    guidePlanRef.current(on, mix);
    if (notify) songPrefsListenerRef.current?.({ listenMode: modeRef.current, trackMix: mix });
  }

  function applySpeed(rate: number) {
    setSpeed(rate);
    void engine.setPlaybackRate(rate);
    songPrefsListenerRef.current?.({ speed: clampSpeed(rate) });
  }

  function applyFreeBpm(nextBpm: number) {
    const rounded = Math.max(1, Math.round(nextBpm));
    setBpm(rounded);
    engine.setLiveBpm(rounded);
    songPrefsListenerRef.current?.({ bpm: rounded });
  }

  function toggleSolo(id: StemId) {
    const mix = soloTrack(mixRef.current, id);
    setSolo(mix.solo === id ? id : null);
    rememberMix(mix);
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
    applySpeed,
    applyFreeBpm,
    setSongPrefsListener,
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
    listenMode,
    mixRows,
    trackMix,
    guideNotice,
    separateHint,
    difficulties,
    chartTracks: boundPackage ? importer.session?.tracks ?? [] : [],
    chartTrack: importer.track,
    showTracks: showTrackList(mixRows),
    separatePhase: desk.phase,
    separateDetail: desk.detail,
    canSeparate: desk.support.ok && (Boolean(desk.file) || importer.liveAudio.length > 0 || stemsReady),
    separateBlocked: desk.support.ok ? "" : desk.support.blocked,
    listenOptions: listenChoices({
      hasSong: stemsReady || importer.liveAudio.some((file) => Boolean(file.url)) || Boolean(playback?.other || playback?.backing),
      hasStems: separated,
    }),
    chooseDifficulty,
    chooseTrack,
    chooseListen,
    toggleTrackMute,
    toggleTrackSolo,
    separateSong,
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
    commitPieces,
    adoptPieces,
    enableAllPieces,
    pieceHeld,
  };
}

export type Trainer = ReturnType<typeof useTrainer>;
