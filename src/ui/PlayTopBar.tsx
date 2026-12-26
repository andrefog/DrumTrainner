import type { ReactNode } from "react";
import {
  AUDIO_OUTPUT_PROFILE_META,
  formatOutputProfileBadge,
  type AudioOutputProfileId,
} from "../audio/outputLatency";
import { useFullscreen, type FullscreenState } from "../hooks/useFullscreen";
import type { JudgeDifficultyId } from "../judge/difficulty";
import { spanPreview, toggleLoop, type LoopMarks } from "../train/loop";
import {
  BackIcon,
  Maximize2Icon,
  MenuIcon,
  Minimize2Icon,
  PauseIcon,
  PencilIcon,
  PlayIcon,
  StaffVisibilityIcon,
  StopIcon,
} from "./toolIcons";
import { HandsIcon, LoopIcon, MetronomeIcon, NoteIcon } from "./transportIcons";
import { BpmStepper } from "./BpmStepper";
import { DifficultyPicker } from "./DifficultyPicker";
import { FavoriteStarIcon } from "./SongShelfPanel";
import { ViewModeSwitch } from "./ViewModeSwitch";
import type { ExperienceMode, ThemeId } from "../theme/themes";
import type { VisualMode } from "../types/score";

export function PlayTopBar({
  title,
  isFavorite,
  onToggleFavorite,
  canEdit,
  canForkCopy = false,
  judgeDifficulty,
  onJudgeDifficulty,
  outputProfile,
  outputLatencyMs = 0,
  onToggleOutputProfile,
  onResyncSession,
  playing,
  countIn,
  loop,
  loopError,
  songBpm,
  rate,
  freeBpm,
  hasAudio,
  metronome,
  experienceMode = "adult",
  theme = "studio-light",
  handsActive = false,
  handsAuto = false,
  onToggleHands,
  mode,
  scoreOpen,
  scoreLabel,
  showScoreToggle = true,
  compact = false,
  onMenu,
  onEdit,
  onForkCopy,
  onReturnToEditor,
  onPlay,
  onStop,
  onLoop,
  onTempo,
  onMetronome,
  onMode,
  onToggleScore,
  mixer,
  fullscreen,
}: {
  title: string;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  canEdit: boolean;
  canForkCopy?: boolean;
  judgeDifficulty: JudgeDifficultyId;
  onJudgeDifficulty: (next: JudgeDifficultyId) => void;
  outputProfile?: AudioOutputProfileId;
  outputLatencyMs?: number;
  onToggleOutputProfile?: () => void;
  onResyncSession?: () => void;
  playing: boolean;
  countIn: boolean;
  loop: LoopMarks;
  loopError: string;
  songBpm: number;
  rate: number;
  freeBpm: number;
  hasAudio: boolean;
  metronome: boolean;
  experienceMode?: ExperienceMode;
  theme?: ThemeId;
  handsActive?: boolean;
  handsAuto?: boolean;
  onToggleHands?: () => void;
  mode: VisualMode;
  scoreOpen: boolean;
  scoreLabel: string;
  showScoreToggle?: boolean;
  compact?: boolean;
  onMenu: () => void;
  onEdit?: () => void;
  onForkCopy?: () => void;
  onReturnToEditor?: () => void;
  onPlay: () => void;
  onStop: () => void;
  onLoop: (marks: LoopMarks, error: string) => void;
  onTempo: (bpm: number, rate: number) => void;
  onMetronome: (on: boolean) => void;
  onMode: (mode: VisualMode) => void;
  onToggleScore: () => void;
  mixer: ReactNode;
  fullscreen?: Pick<FullscreenState, "isSupported" | "isFullscreen" | "toggleFullscreen">;
}) {
  const autoFullscreen = useFullscreen();
  const fs = fullscreen ?? autoFullscreen;
  const passage = spanPreview(loop) != null;
  const playLabel = countIn ? "Contagem" : playing ? "Pausar" : "Tocar";
  return (
    <header className="play-top" data-screen="topbar" data-compact={compact ? "1" : "0"}>
      <div className="top-left">
        <button type="button" className="round-btn" data-tone="blue" aria-label="Menu" title="Menu" onClick={onMenu}>
          <MenuIcon />
        </button>
        {onReturnToEditor ? (
          <button
            type="button"
            className="round-btn"
            aria-label="Voltar ao editor"
            title="Voltar ao editor"
            onClick={onReturnToEditor}
          >
            <BackIcon />
          </button>
        ) : null}
        <div className="song-stack">
          <div className="song-pill">
            <button type="button" className="song-pill-main" title={title} onClick={onMenu}>
              <NoteIcon size={18} />
              <span>{title}</span>
            </button>
            {onToggleFavorite ? (
              <button
                type="button"
                className={`song-fav-btn${isFavorite ? " is-on" : ""}`}
                aria-label={isFavorite ? "Remover dos favoritos" : "Adicionar aos favoritos"}
                title={isFavorite ? "Remover dos favoritos" : "Favoritar música"}
                aria-pressed={Boolean(isFavorite)}
                onClick={onToggleFavorite}
              >
                <FavoriteStarIcon filled={Boolean(isFavorite)} size={16} />
              </button>
            ) : null}
            {(canForkCopy && onForkCopy) || (canEdit && onEdit) ? (
              <button
                type="button"
                className="song-edit"
                aria-label="Editar no Estúdio"
                title="Editar no Estúdio"
                onClick={onForkCopy ?? onEdit}
              >
                <PencilIcon />
              </button>
            ) : null}
          </div>
          <div className="song-sub-row">
            <DifficultyPicker value={judgeDifficulty} onChange={onJudgeDifficulty} variant="topbar" />
            {outputProfile && onToggleOutputProfile ? (
              <button
                type="button"
                className={`output-profile-pill is-${outputProfile}`}
                data-output-profile={outputProfile}
                aria-label={`Saída de áudio: ${AUDIO_OUTPUT_PROFILE_META[outputProfile].label} (${outputLatencyMs} ms). Toque para alternar`}
                title={`Saída de áudio: ${AUDIO_OUTPUT_PROFILE_META[outputProfile].label} (${outputLatencyMs} ms) — clique para alternar`}
                onClick={onToggleOutputProfile}
              >
                <span className="output-profile-dot" aria-hidden="true" />
                <span>{formatOutputProfileBadge(outputProfile, outputLatencyMs)}</span>
              </button>
            ) : null}
            {onResyncSession ? (
              <button
                type="button"
                className="resync-pill-btn"
                data-action="resync-session"
                aria-label="Re-sincronizar latência de áudio"
                title="Re-sincronizar latência de áudio (1-2-3-4)"
                onClick={onResyncSession}
              >
                <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                  <path
                    d="M21 12a9 9 0 0 1-15.4 6.36M3 12a9 9 0 0 1 15.4-6.36"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                  <path
                    d="M18 3v4h-4M6 21v-4h4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span>Re-sincronizar</span>
              </button>
            ) : null}
          </div>
        </div>
      </div>
      <div className="top-center">
        <div className="transport-group">
          <button
            type="button"
            className="round-btn play-btn candy-btn"
            aria-label={playLabel}
            title={playLabel}
            onClick={onPlay}
          >
            {playing && !countIn ? <PauseIcon /> : <PlayIcon />}
          </button>
          <div className="transport-stack">
            <div className="transport-side">
              <button
                type="button"
                className="round-btn stop-btn candy-btn"
                aria-label="Parar"
                title="Parar"
                onClick={onStop}
              >
                <StopIcon />
              </button>
              <button
                type="button"
                className={`round-btn loop-btn${loop.enabled ? " is-on candy-btn" : " candy-pill-white"}`}
                aria-label="Loop"
                title="Loop"
                aria-pressed={loop.enabled}
                onClick={() => {
                  const result = toggleLoop(loop);
                  onLoop(result.marks, result.error ?? "");
                }}
              >
                <LoopIcon size={18} />
                {passage ? <span className="loop-ab">AB</span> : null}
              </button>
            </div>
            <BpmStepper songBpm={songBpm} rate={rate} freeBpm={freeBpm} hasAudio={hasAudio} onTempo={onTempo} />
          </div>
        </div>
        {loopError ? <p className="transport-error" role="status">{loopError}</p> : null}
      </div>
      <div className="top-right">
        <div className="top-right-row">
          <button
            type="button"
            className={`round-btn is-metro${metronome ? " is-on" : ""}`}
            aria-label="Metrônomo"
            title="Metrônomo"
            aria-pressed={metronome}
            onClick={() => onMetronome(!metronome)}
          >
            <MetronomeIcon />
          </button>
          {onToggleHands ? (
            <button
              type="button"
              className={`round-btn is-hands${handsActive ? " is-on" : ""}${handsAuto ? " is-auto" : ""}`}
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
              <HandsIcon experienceMode={experienceMode} theme={theme} size={experienceMode === "kids" ? 28 : 22} />
            </button>
          ) : null}
          {mixer}
        </div>
        <div className="top-right-row">
          <ViewModeSwitch mode={mode} onMode={onMode} />
          {showScoreToggle ? (
            <button
              type="button"
              className="round-btn"
              aria-label={scoreLabel}
              title={scoreLabel}
              aria-pressed={scoreOpen}
              onClick={onToggleScore}
            >
              <StaffVisibilityIcon visible={scoreOpen} />
            </button>
          ) : null}
          {fs.isSupported ? (
            <button
              type="button"
              className={`round-btn fullscreen-btn${fs.isFullscreen ? " is-on" : ""}`}
              data-action="fullscreen"
              aria-label={fs.isFullscreen ? "Sair da tela cheia" : "Entrar em tela cheia"}
              title={fs.isFullscreen ? "Sair da tela cheia" : "Tela cheia"}
              aria-pressed={fs.isFullscreen}
              onClick={() => void fs.toggleFullscreen()}
            >
              {fs.isFullscreen ? <Minimize2Icon /> : <Maximize2Icon />}
            </button>
          ) : null}
        </div>
      </div>
    </header>
  );
}
