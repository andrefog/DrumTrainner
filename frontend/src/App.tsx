import { bandMenuLabel, withBand, withDrums, withDrumsPercent, withFullMix } from "./audio/mixRouting";
import { START_MODES, type StartMode } from "./audio/leadIn";
import { formatOffsetMs } from "./audio/sync";
import { midiStatusLabel } from "./input/midiMap";
import { PRESETS } from "./score/presets";
import { sameChart } from "./separate/songAudio";
import { downloadSong } from "./song/download";
import { withMark, toggleLoop } from "./train/loop";
import { matchingPreset, piecesForPreset, togglePiece } from "./train/pieces";
import { BandMenu } from "./ui/BandMenu";
import { ChartEditor } from "./ui/ChartEditor";
import { AudioIcon, ChartIcon, EditorIcon } from "./ui/dockIcons";
import { ImportPanel } from "./ui/ImportPanel";
import { MidiPanel } from "./ui/MidiPanel";
import { Modal } from "./ui/Modal";
import { PieceFooter } from "./ui/PieceFooter";
import { SeparatePanel } from "./ui/SeparatePanel";
import { SummaryModal } from "./ui/SummaryModal";
import { SyncStrip } from "./ui/SyncStrip";
import { TrainingBar } from "./ui/TrainingBar";
import { useTrainer } from "./ui/useTrainer";
import "./styles/app.css";

export default function App() {
  const {
    engine,
    gameRef,
    upperRef,
    hud,
    presetId,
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
    playback,
    editorOpen,
    setEditorOpen,
    separated,
    fullMixReady,
    audioError,
    syncNote,
    setSyncNote,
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
    midiOpen,
    setMidiOpen,
    openSummary,
    setDismissedSummary,
    choices,
    hasDrums,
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
    applyLoop,
    applyPieces,
  } = useTrainer();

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
          <select value={presetId} onChange={(event) => selectPreset(event.target.value)}>
            <option value="">— personalizado —</option>
            {Object.entries(PRESETS).map(([id, score]) => (
              <option key={id} value={id}>
                {score.title}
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
            onChange={(event) => {
              const value = +event.target.value;
              setBpm(value);
              engine.clock.setBpm(value);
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
            onChange={(event) => {
              const value = +event.target.value;
              setLatency(value);
              engine.clock.setLatency(value);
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
            onChange={(event) => {
              const value = +event.target.value;
              setZoom(value);
              engine.setZoom(value);
            }}
          />
          <span className="val">{zoom.toFixed(1)}</span>x
        </label>

        <div className="check-group">
          <label>
            <input
              type="checkbox"
              checked={metronome}
              onChange={(event) => {
                setMetronome(event.target.checked);
                engine.clock.setMetronome(event.target.checked);
              }}
            />{" "}
            Metrônomo
          </label>
          <label>
            <input
              type="checkbox"
              checked={hitSound}
              onChange={(event) => {
                setHitSound(event.target.checked);
                engine.clock.setHitSound(event.target.checked);
              }}
            />{" "}
            Som ao bater
          </label>
          <label>
            <input
              type="checkbox"
              checked={guide}
              onChange={(event) => {
                setGuide(event.target.checked);
                engine.clock.setGuide(event.target.checked);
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
                const next = event.target.value as StartMode;
                setStartMode(next);
                engine.setStartMode(next);
              }}
            >
              {START_MODES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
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
        <span
          className="pill"
          title={
            chart
              ? [chart.artist, chart.title, chart.source?.charter].filter(Boolean).join(" — ")
              : "Nenhum chart carregado"
          }
        >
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
        {separated && fullMixReady && (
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
              onChange={(event) => {
                setColoredNotes(event.target.checked);
                engine.setColoredNotes(event.target.checked);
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
            {hud.timingLabel === "No tempo" ? "No tempo" : `${hud.timingLabel} ${Math.abs(hud.timingMs)} ms`}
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

      <PieceFooter hud={hud} activePieces={activePieces} onHit={(id) => engine.input.emit(id, 110)} />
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
        <Modal
          title="MIDI e pads"
          onClose={() => {
            engine.input.armLearn(null);
            setMidiOpen(false);
          }}
        >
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
            onOffset={noteOffset}
            onFullMix={(on) => updateRoute((current) => withFullMix(current, on))}
            onAutoSync={() => void runAutoSync()}
            onReady={(result, keepFour) => void onSeparated(result, keepFour)}
          />
        </Modal>
      )}
      {editorOpen && (
        <ChartEditor
          source={chart}
          backingUrl={playback?.backing ?? null}
          canKeepAudio={stemsReady}
          onClose={() => setEditorOpen(false)}
          onTest={(song, keepAudio) => void testEdited(song, keepAudio)}
        />
      )}
    </div>
  );
}
