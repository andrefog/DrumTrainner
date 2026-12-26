import {
  CALL_RESPONSE_PAUSE_IDS,
  CALL_RESPONSE_PAUSE_LABEL,
  PRACTICE_START_MODE_HINT,
  PRACTICE_START_MODE_IDS,
  PRACTICE_START_MODE_LABEL,
  WAIT_CHORD_MODE_HINT,
  WAIT_CHORD_MODE_IDS,
  WAIT_CHORD_MODE_LABEL,
  WAIT_DIFFICULTY_IDS,
  WAIT_DIFFICULTY_LABEL,
  type CallResponsePauseId,
  type PracticeStartMode,
  type WaitChordMode,
  type WaitDifficulty,
  type WaitStatus,
} from "../../engine/waitMode";
import type { NoteStyle } from "../../prefs/uiPrefs";
import type { ExperienceMode, ThemeId } from "../../theme/themes";
import { AudioOutputQuickControls } from "../AudioOutputQuickControls";
import { useAudioSession } from "../AudioSessionContext";
import { NoteStyleSwitch } from "../NoteStyleSwitch";
import { BackIcon, PauseIcon, PencilIcon, PlayIcon, SoundIcon } from "../toolIcons";
import { HandsIcon, MetronomeIcon, SpeakerOffIcon } from "../transportIcons";

export type WaitWarmupControls = {
  step: number;
  total: number;
  onNext: () => void;
};

type Props = {
  title: string;
  barRangeLabel: string;
  backLabel?: string;
  warmup?: WaitWarmupControls;
  handsActive?: boolean;
  handsAuto?: boolean;
  onToggleHands?: () => void;
  status: WaitStatus;
  bpm: number;
  targetBpm?: number;
  requireTargetToAdvance?: boolean;
  metronome: boolean;
  hasSongAudio?: boolean;
  songAudioEnabled?: boolean;
  onToggleSongAudio?: () => void;
  callResponse?: boolean;
  callResponsePause?: CallResponsePauseId;
  adaptiveTempo?: boolean;
  difficulty: WaitDifficulty;
  chordMode: WaitChordMode;
  startMode: PracticeStartMode;
  noteStyle: NoteStyle;
  experienceMode?: ExperienceMode;
  theme: ThemeId;
  onBack: () => void;
  onTogglePlay: () => void;
  onRestart: () => void;
  onBpmDelta: (delta: number) => void;
  onBpmReset: () => void;
  onToggleMetronome: () => void;
  onToggleCallResponse?: () => void;
  onCallResponsePause?: (next: CallResponsePauseId) => void;
  onToggleAdaptiveTempo?: () => void;
  onDifficulty: (next: WaitDifficulty) => void;
  onChordMode: (next: WaitChordMode) => void;
  onStartMode: (next: PracticeStartMode) => void;
  onNoteStyle: (next: NoteStyle) => void;
  onEditInStudio?: () => void;
};

export function WaitModeHeader({
  title,
  barRangeLabel,
  backLabel = "← Partitura",
  warmup,
  handsActive = false,
  handsAuto = false,
  onToggleHands,
  status,
  bpm,
  targetBpm,
  requireTargetToAdvance = false,
  metronome,
  hasSongAudio = false,
  songAudioEnabled = false,
  onToggleSongAudio,
  callResponse = false,
  callResponsePause = "none",
  adaptiveTempo = false,
  difficulty,
  chordMode,
  startMode,
  noteStyle,
  experienceMode = "adult",
  theme,
  onBack,
  onTogglePlay,
  onRestart,
  onBpmDelta,
  onBpmReset,
  onToggleMetronome,
  onToggleCallResponse,
  onCallResponsePause,
  onToggleAdaptiveTempo,
  onDifficulty,
  onChordMode,
  onStartMode,
  onNoteStyle,
  onEditInStudio,
  onPauseForResync,
}: Props & { onPauseForResync?: () => void }) {
  const audioSession = useAudioSession();
  const running =
    status === "playing" ||
    status === "waiting" ||
    status === "counting_in" ||
    status === "armed";
  const backAria = backLabel.replace(/^[←\s]+/, "").trim() || "Voltar";
  return (
    <header className="wm-header">
      <div className="wm-header-left">
        <button type="button" className="wm-back-btn icon-action-btn" aria-label={backAria} title={backAria} onClick={onBack}>
          <BackIcon />
        </button>
        <div className="wm-title-group" title={`${title} • ${barRangeLabel}`}>
          <strong className="wm-title">{title}</strong>
          <span className="wm-range">{barRangeLabel}</span>
        </div>
        {warmup ? (
          <div className="wm-warmup-bar" role="group" aria-label="Progresso do aquecimento">
            <span className="wm-warmup-badge">
              ⚡ {warmup.step}/{warmup.total}
            </span>
            <button type="button" className="wm-warmup-next" onClick={warmup.onNext}>
              {warmup.step < warmup.total ? "Próximo →" : "Concluir ✓"}
            </button>
          </div>
        ) : null}
      </div>

      <div className="wm-header-transport">
        <button
          type="button"
          className={`wm-play-btn${running ? " is-running" : ""}`}
          aria-label={running ? "Pausar" : "Tocar"}
          title={running ? "Pausar" : "Tocar"}
          onClick={onTogglePlay}
        >
          {running ? <PauseIcon /> : <PlayIcon />}
        </button>
        <button
          type="button"
          className="wm-icon-btn"
          aria-label="Reiniciar trecho"
          title="Reiniciar"
          onClick={onRestart}
        >
          <RestartIcon />
        </button>
        <div className="wm-bpm" role="group" aria-label="Andamento em BPM">
          <button type="button" className="wm-bpm-btn" aria-label="Diminuir BPM" onClick={() => onBpmDelta(-5)}>
            −
          </button>
          <button
            type="button"
            className={`wm-bpm-val${requireTargetToAdvance && targetBpm != null && bpm < targetBpm ? " is-below-target" : ""}`}
            title={
              requireTargetToAdvance && targetBpm != null && bpm < targetBpm
                ? `Abaixo do tempo da lição (${targetBpm} BPM). Clique para voltar ao BPM alvo`
                : "Clique para voltar ao BPM original"
            }
            onClick={onBpmReset}
          >
            {bpm} <small>{requireTargetToAdvance && targetBpm != null && bpm < targetBpm ? `/${targetBpm}` : "BPM"}</small>
          </button>
          <button type="button" className="wm-bpm-btn" aria-label="Aumentar BPM" onClick={() => onBpmDelta(5)}>
            +
          </button>
        </div>
        <button
          type="button"
          className={`wm-icon-btn${metronome ? " is-on" : ""}`}
          aria-label="Metrônomo"
          title="Metrônomo"
          aria-pressed={metronome}
          onClick={onToggleMetronome}
        >
          <MetronomeIcon size={20} />
        </button>
        {onToggleSongAudio ? (
          <button
            type="button"
            className={`wm-icon-btn${songAudioEnabled ? " is-on" : ""}`}
            aria-label={
              hasSongAudio
                ? songAudioEnabled
                  ? "Desligar áudio original da música"
                  : "Ligar áudio original da música"
                : songAudioEnabled
                  ? "Desligar áudio guia da bateria"
                  : "Ligar áudio guia da bateria"
            }
            title={
              hasSongAudio
                ? songAudioEnabled
                  ? "Áudio original da música (ligado)"
                  : "Áudio original da música (desligado)"
                : songAudioEnabled
                  ? "Áudio guia da bateria (ligado)"
                  : "Áudio guia da bateria (desligado)"
            }
            aria-pressed={songAudioEnabled}
            onClick={onToggleSongAudio}
          >
            {songAudioEnabled ? <SoundIcon /> : <SpeakerOffIcon size={20} />}
          </button>
        ) : null}
        {onToggleHands ? (
          <button
            type="button"
            className={`wm-icon-btn is-hands${handsActive ? " is-on" : ""}${handsAuto ? " is-auto" : ""}`}
            aria-label={
              handsAuto
                ? handsActive
                  ? "Desativar indicação automática de mãos"
                  : "Ativar indicação automática de mãos"
                : handsActive
                  ? "Ocultar indicação de mãos"
                  : "Mostrar indicação de mãos"
            }
            title={handsAuto ? "Mãos (Auto)" : "Indicação de mãos"}
            aria-pressed={handsActive}
            onClick={onToggleHands}
          >
            <HandsIcon experienceMode={experienceMode} theme={theme} size={experienceMode === "kids" ? 26 : 20} />
          </button>
        ) : null}
      </div>

      <div className="wm-header-controls">
        {onToggleCallResponse || onToggleAdaptiveTempo ? (
          <div className="wm-seg is-learnkit" role="group" aria-label="Recursos de treino guiado">
            {onToggleCallResponse ? (
              <button
                type="button"
                className={callResponse ? "is-on" : ""}
                aria-pressed={callResponse}
                aria-label="Ouça e Repita"
                title="Ouça e Repita: o app toca a frase primeiro e depois é a sua vez"
                onClick={onToggleCallResponse}
              >
                🎧 Ouça e Repita
              </button>
            ) : null}
            {onToggleAdaptiveTempo ? (
              <button
                type="button"
                className={adaptiveTempo ? "is-on" : ""}
                aria-pressed={adaptiveTempo}
                aria-label="BPM automático"
                title="BPM Auto: sobe a velocidade após 2 voltas boas e reduz se precisar"
                onClick={onToggleAdaptiveTempo}
              >
                ⚡ BPM Auto
              </button>
            ) : null}
          </div>
        ) : null}

        {callResponse && onCallResponsePause ? (
          <div className="wm-seg is-call-pause" role="group" aria-label="Pausa entre turnos">
            {CALL_RESPONSE_PAUSE_IDS.map((id) => (
              <button
                key={id}
                type="button"
                className={callResponsePause === id ? "is-on" : ""}
                aria-pressed={callResponsePause === id}
                title={`Pausa entre demonstração e sua vez: ${CALL_RESPONSE_PAUSE_LABEL[id]}`}
                onClick={() => onCallResponsePause(id)}
              >
                {CALL_RESPONSE_PAUSE_LABEL[id]}
              </button>
            ))}
          </div>
        ) : null}

        <div className="wm-seg is-start-mode" role="group" aria-label="Modo de início do treino">
          {PRACTICE_START_MODE_IDS.map((id) => (
            <button
              key={id}
              type="button"
              className={startMode === id ? "is-on" : ""}
              aria-pressed={startMode === id}
              title={PRACTICE_START_MODE_HINT[id]}
              onClick={() => onStartMode(id)}
            >
              {PRACTICE_START_MODE_LABEL[id]}
            </button>
          ))}
        </div>

        <div className="wm-seg" role="group" aria-label="Modo de prática">
          {WAIT_CHORD_MODE_IDS.map((id) => (
            <button
              key={id}
              type="button"
              className={chordMode === id ? "is-on" : ""}
              aria-pressed={chordMode === id}
              title={WAIT_CHORD_MODE_HINT[id]}
              onClick={() => onChordMode(id)}
            >
              {WAIT_CHORD_MODE_LABEL[id]}
            </button>
          ))}
        </div>

        <div className="wm-seg" role="group" aria-label="Dificuldade do treino">
          {WAIT_DIFFICULTY_IDS.map((id) => (
            <button
              key={id}
              type="button"
              className={difficulty === id ? "is-on" : ""}
              aria-pressed={difficulty === id}
              onClick={() => onDifficulty(id)}
            >
              {WAIT_DIFFICULTY_LABEL[id]}
            </button>
          ))}
        </div>

        <div className="wm-style-wrap">
          <NoteStyleSwitch noteStyle={noteStyle} theme={theme} onChange={onNoteStyle} />
        </div>
        {audioSession ? (
          <AudioOutputQuickControls
            outputProfile={audioSession.outputProfile}
            outputLatencyMs={audioSession.outputLatencyMs}
            onToggleOutputProfile={audioSession.toggleOutputProfile}
            onResyncSession={() => {
              onPauseForResync?.();
              audioSession.openResync(bpm);
            }}
            compactLabel
          />
        ) : null}
        {onEditInStudio ? (
          <button
            type="button"
            className="wm-edit-studio wm-icon-btn icon-action-btn"
            aria-label="Editar no Estúdio"
            title="Editar no Estúdio"
            onClick={onEditInStudio}
          >
            <PencilIcon />
          </button>
        ) : null}
      </div>
    </header>
  );
}

function RestartIcon() {
  return (
    <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
      <path
        d="M5.5 11.5A6.5 6.5 0 1 1 7.4 16.4"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M5.2 6.5v5h5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
