import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { drumBedOf, guideDrumPlan } from "../audio/guideDrums";
import type { InstrumentPart } from "../audio/instrumentParts";
import {
  allMidiDrumsMuted,
  buildMidiDrumGroups,
  initialMidiDrumMix,
  resolveDynamicMixPanelState,
  setMidiDrumGroupVolume as updateMidiDrumGroupVolume,
  setMidiDrumMasterVolume as updateMidiDrumMasterVolume,
  toggleAllMidiDrums as flipAllMidiDrums,
  toggleMidiDrumGroupMute,
  type DrumChartNoteRef,
  type MidiDrumGroupId,
  type MidiDrumMixState,
} from "../audio/midiMix";
import { bandChoices, initialMixRoute, stemGains, type MixRoute } from "../audio/mixRouting";
import {
  buildMixRows,
  DRUM_TRACK_ID,
  initialTrackMix,
  listenChoices,
  mixForListenMode,
  nextGuideForListenMode,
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
import {
  defaultMixerVolumesPatch,
  sharedGlobalSettingsStore,
  type GlobalAudioSettings,
} from "../prefs/globalSettings";
import { scoreById } from "../score/catalog";
import { AudioDesk } from "../separate/AudioDesk";
import type { CheckpointSummary } from "../separate/checkpoint";
import { applyOffset, shellSong, withStemRefs } from "../separate/songAudio";
import {
  inspectCheckpointForHash,
  inspectSeparationCheckpoint,
  type ReadySeparation,
} from "../separate/run";
import {
  SEPARATION_CANCELLED_TOAST,
  SEPARATION_DONE_TOAST,
  SEPARATION_START_TOAST,
  separationErrorToast,
} from "../separate/separationToasts";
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
import type { ToastTone } from "./ToastMessage";
import { emptyHud } from "./emptyHud";

const EMPTY_AUDIO = { drums: null, backing: null, other: null, bass: null, vocals: null };
const EMPTY_CHART_NOTES: readonly DrumChartNoteRef[] = [];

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
  const [trackVolumes, setTrackVolumes] = useState<Record<string, number>>(() => ({
    ...sharedGlobalSettingsStore().get().audio.trackVolumes,
  }));
  const [midiDrumMix, setMidiDrumMix] = useState<MidiDrumMixState>(() =>
    restoreMidiDrumMixFromAudio(sharedGlobalSettingsStore().get().audio, false),
  );
  const [melodicParts, setMelodicParts] = useState<InstrumentPart[]>([]);
  const [separationNotice, setSeparationNotice] = useState<{
    id: number;
    message: string;
    tone: ToastTone;
  } | null>(null);
  const noticeSeq = useRef(0);
  const emitSeparationToast = useCallback((message: string, tone: ToastTone) => {
    noticeSeq.current += 1;
    setSeparationNotice({ id: noticeSeq.current, message, tone });
  }, []);
  const [guideNotice, setGuideNotice] = useState(false);
  const [separateHint, setSeparateHint] = useState("");
  const [separationCheckpoint, setSeparationCheckpoint] = useState<CheckpointSummary | null>(null);
  const separationCheckpointRef = useRef<CheckpointSummary | null>(null);
  separationCheckpointRef.current = separationCheckpoint;
  const songAudioHashRef = useRef<string | null>(null);
  const [difficulties, setDifficulties] = useState<Difficulty[]>([]);
  const [boundPackage, setBoundPackage] = useState(false);
  const stemsReadyRef = useRef(false);
  stemsReadyRef.current = stemsReady;
  const guideRef = useRef(guide);
  guideRef.current = guide;
  const mixRef = useRef(trackMix);
  mixRef.current = trackMix;
  const trackVolumesRef = useRef(trackVolumes);
  trackVolumesRef.current = trackVolumes;
  const midiDrumMixRef = useRef(midiDrumMix);
  midiDrumMixRef.current = midiDrumMix;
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
  const presetIdRef = useRef(presetId);
  presetIdRef.current = presetId;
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

  function currentChartNotes(): readonly DrumChartNoteRef[] {
    return chartRef.current?.notes ?? scoreById(presetIdRef.current)?.notes ?? engine.loop.score?.notes ?? [];
  }

  function currentSongAudioAvailable(): boolean {
    const audio = playbackRef.current;
    return (
      stemsReadyRef.current ||
      Boolean(audio && (audio.other || audio.backing || audio.drums || audio.bass || audio.vocals)) ||
      importer.liveAudio.some((file) => Boolean(file.url))
    );
  }

  function currentBed() {
    return drumBedOf(modeRef.current, separatedRef.current, currentSongAudioAvailable());
  }

  function pushMix(mix: TrackMix) {
    const rows = rowsRef.current;
    const volumes = trackVolumesRef.current;
    const inMidi = modeRef.current === "none";
    const soloRow = rows.find((row) => row.id === mix.solo);
    const midiSolo = soloRow?.kind === "midi";
    let soloStem: StemId | null = null;
    for (const row of rows) {
      if (row.kind === "midi") {
        engine.setInstrumentVolume(row.id, volumes[row.id] ?? 1);
        continue;
      }
      if (!row.stem) continue;
      engine.setStemMuted(row.stem, midiSolo ? true : Boolean(mix.muted[row.id]));
      const fallbackVol = row.id === DRUM_TRACK_ID ? 0.7 : 1;
      engine.setStemVolume(row.stem, volumes[row.id] ?? fallbackVol);
      if (!midiSolo && mix.solo === row.id) soloStem = row.stem;
    }
    engine.setFullMixVolume(volumes.song ?? 1);
    engine.setStemSolo(soloStem);
    if (inMidi) {
      engine.setInstrumentAudible(
        new Set(rows.filter((row) => row.kind === "midi" && isAudible(mix, row.id)).map((row) => row.id)),
      );
    } else {
      engine.setInstrumentAudible(new Set());
      engine.instruments.silence();
    }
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
    engine.setAudioSilenced(mode === "song" && Boolean(mix.muted.song));
  }

  const guidePlanRef = useRef<(on: boolean, mix: TrackMix) => void>(() => {});
  guidePlanRef.current = (on: boolean, mix: TrackMix) => {
    const inMidi = modeRef.current === "none";
    const bed = currentBed();
    const separatedStems = bed === "separated";
    const partialKit = stemsReadyRef.current && !isFullKit(piecesRef.current);
    const drumsChannelAudible = inMidi
      ? !allMidiDrumsMuted(midiDrumMixRef.current, buildMidiDrumGroups(currentChartNotes()))
      : separatedStems
        ? on && isAudible(mix, DRUM_TRACK_ID)
        : !mix.muted.song;

    const plan = guideDrumPlan({
      guide: separatedStems ? drumsChannelAudible : on,
      bed,
      kitSuspended: partialKit,
    });
    pushMix(mix);
    if (inMidi) {
      engine.setMidiDrumMix(midiDrumMixRef.current);
      engine.clock.setGuide(drumsChannelAudible);
    } else {
      engine.setMidiDrumMix(null);
      engine.clock.setGuide(plan.midiGuide);
    }
    if (plan.stemMuted != null) {
      engine.setStemMuted("drums", plan.stemMuted);
      if (!plan.stemMuted) engine.setStemVolume("drums", trackVolumesRef.current[DRUM_TRACK_ID] ?? 0.7);
    }
    const choice = engine.syncAudible(piecesRef.current, stemsReadyRef.current, {
      separatedStems,
      drumsChannelOn: drumsChannelAudible,
    });
    setKitWarning(choice.warn);
    setGuideNotice(inMidi ? false : plan.offerSeparation);
  };

  function rowsFor(mode: ListenMode): MixRow[] {
    return buildMixRows({
      mode,
      separated: separatedRef.current,
      stemIds: engine.loadedStemIds(),
      parts: partsRef.current,
      hasChart: currentChartNotes().length > 0,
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
    // Clone Hero .chart files store 5-fret lanes, never musical pitches; only keep real musical MIDI tracks.
    const parts = session && session.kind !== "chart" ? session.melodic(importer.difficulty, importer.track) : [];
    partsRef.current = parts;
    setMelodicParts(parts);
    engine.setInstrumentParts(parts);
    setDifficulties(session ? presentDifficulties(session, importer.track) : []);
    setBoundPackage(Boolean(session));
  }

  const applyPieces = useCallback((next: PieceId[]) => {
    piecesRef.current = next;
    setActivePieces(next);
    engine.setActivePieces(next);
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
    const position = engine.clock.audioTimeForBeat(engine.clock.effectiveBeat());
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
    desk.takeFile(null);
    desk.noteChartAudio(song.audio?.mix ?? "");
    desk.adoptOffset(song.offsetMs);
    songAudioHashRef.current = null;
    separationCheckpointRef.current = null;
    setSeparationCheckpoint(null);
    playbackRef.current = playback;
    chartRef.current = song;
    presetIdRef.current = "";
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
    const persistedAudio = sharedGlobalSettingsStore().get().audio;
    const restoredVolumes = { ...persistedAudio.trackVolumes };
    trackVolumesRef.current = restoredVolumes;
    setTrackVolumes(restoredVolumes);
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
    const freshMidiDrums = restoreMidiDrumMixFromAudio(persistedAudio, false);
    midiDrumMixRef.current = freshMidiDrums;
    setMidiDrumMix(freshMidiDrums);
    engine.setMidiDrumMix(freshMidiDrums);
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
      const fallbackMix = applyPersistedTrackMutes(initialTrackMix(rows, mode), persistedAudio.trackMutes);
      if (mode === "none" && persistedAudio.trackMutes[DRUM_TRACK_ID] === undefined) {
        // In MIDI Mode, drums start audible unless saved preferences explicitly muted them.
        fallbackMix.muted[DRUM_TRACK_ID] = false;
      }
      const restoredMix = resolveSavedTrackMix(savedPrefs?.trackMix, rows, fallbackMix);
      const mix = installRows(mode, restoredMix);
      const drumsOn =
        mode === "none"
          ? !restoredMix.muted[DRUM_TRACK_ID]
          : rows.some((row) => row.id === DRUM_TRACK_ID)
            ? !mix.muted[DRUM_TRACK_ID]
            : false;
      guideRef.current = drumsOn;
      setGuide(drumsOn);
      if (mode === "none") {
        const syncedMidi = { ...freshMidiDrums, masterMuted: !drumsOn };
        midiDrumMixRef.current = syncedMidi;
        setMidiDrumMix(syncedMidi);
        engine.setMidiDrumMix(syncedMidi);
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
      // On-demand separation: never launch HTDemucs automatically, only restore already-cached stems from IndexedDB.
      if (!stemPack && gen === sepGen.current && audible) {
        void maybeRestoreCachedStems(gen);
      } else {
        pendingPrefsRef.current = null;
      }
    } catch (caught) {
      setAudioError(caught instanceof Error ? caught.message : "Falha ao abrir o chart.");
    }
  }

  /**
   * Silently restores previously separated stems if already cached in IndexedDB,
   * or surfaces an existing partial checkpoint (`Continuar separação (n/total)`).
   * Never initiates a new HTDemucs separation automatically.
   */
  async function maybeRestoreCachedStems(gen: number) {
    const picked = samePackage(chartRef.current ?? ({} as Song))
      ? mixFileOf(importer.liveAudio)
      : null;
    const url = picked?.url ?? playbackRef.current?.other ?? playbackRef.current?.backing ?? "";
    if (!url) {
      pendingPrefsRef.current = null;
      return;
    }
    const roles = picked ? importer.liveAudio.map((file) => file.role) : (["mix"] as const);
    let cached = false;
    let file: File;
    let hash = "";
    try {
      file = await fileFromUrl(url, picked?.name || chartRef.current?.audio?.mix || "audio");
      hash = await sha256Hex(await file.arrayBuffer());
      if (gen !== sepGen.current) return;
      songAudioHashRef.current = hash;
      cached = reuseCachedStems(await readSeparation(hash).catch(() => null), true);
    } catch {
      pendingPrefsRef.current = null;
      return;
    }
    if (gen !== sepGen.current) return;
    let hasCheckpoint = false;
    if (!cached) {
      const checkpoint = await inspectCheckpointForHash(hash).catch(() => null);
      hasCheckpoint = checkpoint != null;
      if (gen === sepGen.current) {
        separationCheckpointRef.current = checkpoint;
        setSeparationCheckpoint(checkpoint);
      }
    }
    const decision = decideAutoSeparate({
      training: false,
      roles: [...roles],
      supportOk: desk.support.ok,
      cached,
      hasCheckpoint,
    });
    if (!decision.run) {
      pendingPrefsRef.current = null;
      return;
    }
    setSeparateHint("");
    await runSeparation(file, gen, { onDemand: false, cacheOnly: true });
  }

  async function refreshCurrentCheckpoint(gen: number, fallbackFile?: File | null) {
    try {
      const hash = songAudioHashRef.current;
      const checkpoint = hash
        ? await inspectCheckpointForHash(hash)
        : fallbackFile
          ? await inspectSeparationCheckpoint(fallbackFile)
          : null;
      if (gen === sepGen.current) {
        if (checkpoint) songAudioHashRef.current = checkpoint.hash;
        separationCheckpointRef.current = checkpoint;
        setSeparationCheckpoint(checkpoint);
      }
    } catch {
      /* ignore checkpoint read errors */
    }
  }

  async function separateSong() {
    if (desk.isSeparating()) return;
    const gen = sepGen.current;
    try {
      const picked = desk.file ? null : mixFileOf(importer.liveAudio) ?? firstAudioOf(importer.liveAudio);
      const url = picked?.url ?? playbackRef.current?.other ?? playbackRef.current?.backing ?? "";
      const file = desk.file ?? (url ? await fileFromUrl(url, picked?.name || chartRef.current?.audio?.mix || "audio") : null);
      if (!file) {
        const msg = "Essa música não tem áudio para separar.";
        setSeparateHint(msg);
        emitSeparationToast(msg, "error");
        return;
      }
      if (!desk.support.ok) {
        setSeparateHint(desk.support.blocked);
        emitSeparationToast(desk.support.blocked, "error");
        return;
      }
      setSeparateHint("");
      emitSeparationToast(SEPARATION_START_TOAST, "info");
      await runSeparation(file, gen, { onDemand: true, cacheOnly: false });
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Não consegui separar.";
      setSeparateHint(message);
      emitSeparationToast(separationErrorToast(message), "error");
    }
  }

  function cancelSeparation() {
    if (!desk.isSeparating()) return;
    const gen = sepGen.current;
    const currentFile = desk.file;
    desk.cancel();
    emitSeparationToast(SEPARATION_CANCELLED_TOAST, "info");
    void refreshCurrentCheckpoint(gen, currentFile);
  }

  async function runSeparation(
    file: File,
    gen: number,
    options: { onDemand: boolean; cacheOnly: boolean },
  ) {
    desk.keepFour = true;
    desk.takeFile(file);
    const resumeHint = !options.cacheOnly ? separationCheckpointRef.current : null;
    const result = await desk.run(engine.clock.ensure(), {
      cacheOnly: options.cacheOnly,
      resumeCheckpoint: resumeHint,
      onCheckpointWarning: (msg) => emitSeparationToast(msg, "info"),
    });
    if (!result || gen !== sepGen.current) {
      if (!result && gen === sepGen.current && options.onDemand) {
        void refreshCurrentCheckpoint(gen, file);
        if (desk.lastOutcome === "error") {
          const errText = desk.error || desk.support.blocked || "Falha na separação.";
          setSeparateHint(errText);
          emitSeparationToast(separationErrorToast(errText), "error");
        }
      }
      return;
    }
    separationCheckpointRef.current = null;
    setSeparationCheckpoint(null);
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
      const message = caught instanceof Error ? caught.message : "Falha ao colocar as faixas no player.";
      setAudioError(message);
      if (options.onDemand) emitSeparationToast(separationErrorToast(message), "error");
      return;
    }
    if (!engine.hasStems()) {
      const message = engine.stems.playbackError ?? "A separação terminou, mas nenhuma faixa entrou no player.";
      setAudioError(message);
      if (options.onDemand) emitSeparationToast(separationErrorToast(message), "error");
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
    if (mode === "none") fallbackMix.muted[DRUM_TRACK_ID] = false;
    const mix = installRows(mode, resolveSavedTrackMix(pending?.trackMix, rows, fallbackMix));
    const drumsOn =
      mode === "none"
        ? !allMidiDrumsMuted(midiDrumMixRef.current, buildMidiDrumGroups(currentChartNotes()))
        : rows.some((row) => row.id === DRUM_TRACK_ID)
          ? !mix.muted[DRUM_TRACK_ID]
          : false;
    guideRef.current = drumsOn;
    setGuide(drumsOn);
    applyListenEngine(mode, mix);
    guidePlanRef.current(drumsOn, mix);
    if (options.onDemand) {
      emitSeparationToast(SEPARATION_DONE_TOAST, "success");
    }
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
    if (mode !== "none" && !currentSongAudioAvailable()) return;
    pendingPrefsRef.current = null;
    const nextGuide = nextGuideForListenMode(mode, guideRef.current);
    guideRef.current = nextGuide;
    setGuide(nextGuide);
    if (mode === "none") {
      const groups = buildMidiDrumGroups(currentChartNotes());
      if (allMidiDrumsMuted(midiDrumMixRef.current, groups)) {
        const unmuted = flipAllMidiDrums(midiDrumMixRef.current, groups);
        midiDrumMixRef.current = unmuted;
        setMidiDrumMix(unmuted);
      }
    }
    const rows = rowsFor(mode);
    const mix = withMuted(mixForListenMode(mixRef.current, rows, mode), DRUM_TRACK_ID, !nextGuide);
    rowsRef.current = rows;
    mixRef.current = mix;
    modeRef.current = mode;
    setListenMode(mode);
    setMixRows(rows);
    setTrackMix(mix);
    applyListenEngine(mode, mix);
    guidePlanRef.current(nextGuide, mix);
    songPrefsListenerRef.current?.({ listenMode: mode, trackMix: mix });
  }

  function setPlaySource(source: "audio" | "midi") {
    if (source === "midi") {
      chooseListen("none");
      return;
    }
    if (!currentSongAudioAvailable()) return;
    chooseListen(separatedRef.current ? "stems" : "song");
  }

  function rememberMix(mix: TrackMix) {
    pendingPrefsRef.current = null;
    mixRef.current = mix;
    setTrackMix(mix);
    if (modeRef.current !== "none" && rowsRef.current.some((row) => row.id === DRUM_TRACK_ID)) {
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
    const next = muteTrack(mixRef.current, id);
    rememberMix(next);
    const prevMutes = sharedGlobalSettingsStore().get().audio.trackMutes;
    sharedGlobalSettingsStore().patchAudio({
      trackMutes: { ...prevMutes, [id]: Boolean(next.muted[id]) },
    });
  }

  function toggleTrackSolo(id: string) {
    rememberMix(soloTrack(mixRef.current, id));
  }

  function setTrackVolume(id: string, volume: number) {
    const clamped = Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 1;
    const nextVolumes = { ...trackVolumesRef.current, [id]: clamped };
    trackVolumesRef.current = nextVolumes;
    setTrackVolumes(nextVolumes);
    sharedGlobalSettingsStore().patchAudio({ trackVolumes: nextVolumes });

    const row = rowsRef.current.find((item) => item.id === id);
    if (id === "song") {
      engine.setFullMixVolume(clamped);
      if (engine.loadedStemIds().includes("other") && !separatedRef.current) {
        engine.setStemVolume("other", clamped);
      }
    } else if (row?.kind === "midi") {
      engine.setInstrumentVolume(id, clamped);
    } else if (row?.stem) {
      engine.setStemVolume(row.stem, clamped);
    }

    if (clamped > 1e-4 && mixRef.current.muted[id]) {
      const unmuted = withMuted(mixRef.current, id, false);
      rememberMix(unmuted);
      const prevMutes = sharedGlobalSettingsStore().get().audio.trackMutes;
      sharedGlobalSettingsStore().patchAudio({
        trackMutes: { ...prevMutes, [id]: false },
      });
    }
  }

  function commitMidiDrumMix(next: MidiDrumMixState) {
    midiDrumMixRef.current = next;
    setMidiDrumMix(next);
    sharedGlobalSettingsStore().patchAudio({
      midiDrumVolumes: { ...next.volumes },
      midiDrumMutes: { ...next.muted },
      midiDrumMasterVolume: next.masterVolume,
      midiDrumMasterMuted: next.masterMuted,
    });
    if (modeRef.current !== "none") return;
    const groups = buildMidiDrumGroups(currentChartNotes());
    const drumsOn = !allMidiDrumsMuted(next, groups);
    guideRef.current = drumsOn;
    setGuide(drumsOn);
    engine.setMidiDrumMix(next);
    engine.clock.setGuide(drumsOn);
    engine.syncAudible(piecesRef.current, stemsReadyRef.current, {
      separatedStems: false,
      drumsChannelOn: drumsOn,
    });
  }

  function toggleMidiDrumGroup(groupId: MidiDrumGroupId) {
    commitMidiDrumMix(toggleMidiDrumGroupMute(midiDrumMixRef.current, groupId));
  }

  function setMidiDrumGroupVolume(groupId: MidiDrumGroupId, volume: number) {
    commitMidiDrumMix(updateMidiDrumGroupVolume(midiDrumMixRef.current, groupId, volume));
  }

  function toggleAllMidiDrums() {
    commitMidiDrumMix(flipAllMidiDrums(midiDrumMixRef.current, buildMidiDrumGroups(currentChartNotes())));
  }

  function setMidiDrumMasterVolume(volume: number) {
    commitMidiDrumMix(updateMidiDrumMasterVolume(midiDrumMixRef.current, volume));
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

  function selectPreset(id: string, savedPrefs?: SongPlaybackPrefs) {
    pendingPrefsRef.current = null;
    presetIdRef.current = id;
    setPresetId(id);
    if (!id) return;
    chartRef.current = null;
    playbackRef.current = null;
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
    desk.takeFile(null);
    desk.clearLoadedAudio();
    songAudioHashRef.current = null;
    separationCheckpointRef.current = null;
    setSeparationCheckpoint(null);
    partsRef.current = [];
    setMelodicParts([]);
    engine.setInstrumentParts([]);
    rowsRef.current = [];
    mixRef.current = { muted: {}, solo: null };
    const persistedAudio = sharedGlobalSettingsStore().get().audio;
    const restoredVolumes = { ...persistedAudio.trackVolumes };
    trackVolumesRef.current = restoredVolumes;
    setTrackVolumes(restoredVolumes);
    modeRef.current = "none";
    separatedRef.current = false;
    setMixRows([]);
    setTrackMix({ muted: {}, solo: null });
    setListenMode("none");
    setGuideNotice(false);
    setSeparateHint("");
    setDifficulties([]);
    setBoundPackage(false);
    const drumsOn =
      savedPrefs?.trackMix?.muted?.[DRUM_TRACK_ID] === true
        ? false
        : persistedAudio.trackMutes[DRUM_TRACK_ID] === true
          ? false
          : true;
    const freshMidiDrums = restoreMidiDrumMixFromAudio(persistedAudio, !drumsOn);
    guideRef.current = drumsOn;
    setGuide(drumsOn);
    midiDrumMixRef.current = freshMidiDrums;
    setMidiDrumMix(freshMidiDrums);
    engine.setMidiDrumMix(freshMidiDrums);
    engine.clock.setGuide(drumsOn);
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
      bump();
    });
    setBpm(targetBpm);
    engine.syncAudible(activePieces, false, {
      separatedStems: false,
      drumsChannelOn: drumsOn,
    });
  }

  async function loadBacking(file: File) {
    setAudioError("");
    const gen = ++sepGen.current;
    desk.cancel();
    desk.takeFile(file);
    songAudioHashRef.current = null;
    separationCheckpointRef.current = null;
    setSeparationCheckpoint(null);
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
      const persistedAudio = sharedGlobalSettingsStore().get().audio;
      const restoredVolumes = { ...persistedAudio.trackVolumes };
      trackVolumesRef.current = restoredVolumes;
      setTrackVolumes(restoredVolumes);
      quietClick();
      const fallbackMix = applyPersistedTrackMutes(
        initialTrackMix(rowsFor("song"), "song"),
        persistedAudio.trackMutes,
      );
      const mix = installRows("song", fallbackMix);
      guideRef.current = false;
      setGuide(false);
      applyListenEngine("song", mix);
      guidePlanRef.current(false, mix);
      void refreshCurrentCheckpoint(gen, file);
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
    if (modeRef.current === "none") {
      const nextMidi = on
        ? {
            ...midiDrumMixRef.current,
            masterMuted: false,
            masterVolume: midiDrumMixRef.current.masterVolume <= 1e-4 ? 1 : midiDrumMixRef.current.masterVolume,
          }
        : { ...midiDrumMixRef.current, masterMuted: true };
      midiDrumMixRef.current = nextMidi;
      setMidiDrumMix(nextMidi);
    }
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

  const hasSongAudio =
    stemsReady ||
    importer.liveAudio.some((file) => Boolean(file.url)) ||
    Boolean(playback?.other || playback?.backing || playback?.drums || playback?.bass || playback?.vocals);
  const canSeparate = desk.support.ok && (Boolean(desk.file) || hasSongAudio);
  const chartNotesForMix: readonly DrumChartNoteRef[] =
    chart?.notes ?? scoreById(presetId)?.notes ?? engine.loop.score?.notes ?? EMPTY_CHART_NOTES;
  const loadedStemList = useMemo(
    () => activeStems ?? engine.loadedStemIds(),
    [activeStems, engine],
  );
  const dynamicMix = useMemo(
    () =>
      resolveDynamicMixPanelState({
        listenMode,
        separated,
        hasSongAudio,
        stemIds: loadedStemList,
        melodicParts,
        chartNotes: chartNotesForMix,
        canSeparate,
      }),
    [listenMode, separated, hasSongAudio, loadedStemList, melodicParts, chartNotesForMix, canSeparate],
  );

  function resetAllVolumes() {
    sharedGlobalSettingsStore().patchAudio(defaultMixerVolumesPatch());
    trackVolumesRef.current = {};
    setTrackVolumes({});
    const freshMidi = initialMidiDrumMix(false);
    midiDrumMixRef.current = freshMidi;
    setMidiDrumMix(freshMidi);
    engine.setMidiDrumMix(freshMidi);
    const cleanMix = initialTrackMix(rowsRef.current, modeRef.current);
    rememberMix(cleanMix);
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
    hasSongAudio,
    listenMode,
    mixRows,
    trackMix,
    trackVolumes,
    midiDrumMix,
    dynamicMix,
    separationNotice,
    guideNotice,
    separateHint,
    difficulties,
    chartTracks: boundPackage ? importer.session?.tracks ?? [] : [],
    chartTrack: importer.track,
    showTracks: showTrackList(mixRows),
    separatePhase: desk.phase,
    separateProgress: desk.progress,
    separateDetail: desk.detail,
    separationCheckpoint,
    canSeparate,
    separateBlocked: desk.support.ok ? "" : desk.support.blocked,
    listenOptions: listenChoices({
      hasSong: hasSongAudio,
      hasStems: separated,
    }),
    chooseDifficulty,
    chooseTrack,
    chooseListen,
    setPlaySource,
    toggleTrackMute,
    toggleTrackSolo,
    setTrackVolume,
    resetAllVolumes,
    toggleMidiDrumGroup,
    setMidiDrumGroupVolume,
    toggleAllMidiDrums,
    setMidiDrumMasterVolume,
    separateSong,
    cancelSeparation,
    selectPreset,
    onPlay,
    shiftOffset,
    commitOffset,
    tapFirstHit,
    runAutoSync,
    updateRoute,
    noteOffset,
    openImported,
    onSeparated,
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

function restoreMidiDrumMixFromAudio(
  audio: GlobalAudioSettings,
  fallbackMasterMuted: boolean,
): MidiDrumMixState {
  const base = initialMidiDrumMix(fallbackMasterMuted);
  const volumes = { ...base.volumes };
  const muted = { ...base.muted };
  for (const key of Object.keys(volumes) as MidiDrumGroupId[]) {
    const savedVol = audio.midiDrumVolumes[key];
    if (typeof savedVol === "number" && Number.isFinite(savedVol)) {
      volumes[key] = Math.min(1, Math.max(0, savedVol));
    }
    const savedMute = audio.midiDrumMutes[key];
    if (typeof savedMute === "boolean") {
      muted[key] = savedMute;
    }
  }
  return {
    masterVolume:
      typeof audio.midiDrumMasterVolume === "number" && Number.isFinite(audio.midiDrumMasterVolume)
        ? Math.min(1, Math.max(0, audio.midiDrumMasterVolume))
        : base.masterVolume,
    masterMuted: audio.midiDrumMasterMuted || fallbackMasterMuted,
    volumes,
    muted,
  };
}

function applyPersistedTrackMutes(
  base: TrackMix,
  savedMutes: Readonly<Record<string, boolean>>,
): TrackMix {
  const muted = { ...base.muted };
  for (const [id, isMuted] of Object.entries(savedMutes)) {
    if (id in muted || typeof isMuted === "boolean") {
      muted[id] = Boolean(isMuted);
    }
  }
  return { ...base, muted };
}
