import {
  AUDIO_OUTPUT_PROFILE_META,
  formatOutputProfileBadge,
  type AudioOutputProfileId,
} from "../audio/outputLatency";

export function AudioOutputQuickControls({
  outputProfile,
  outputLatencyMs,
  onToggleOutputProfile,
  onResyncSession,
  compactLabel = false,
}: {
  outputProfile: AudioOutputProfileId;
  outputLatencyMs: number;
  onToggleOutputProfile: () => void;
  onResyncSession?: () => void;
  compactLabel?: boolean;
}) {
  const meta = AUDIO_OUTPUT_PROFILE_META[outputProfile];
  return (
    <div className="audio-quick-controls" data-component="audio-quick-controls">
      <button
        type="button"
        className={`output-profile-pill is-${outputProfile}`}
        data-output-profile={outputProfile}
        aria-label={`Saída de áudio: ${meta.label} (${outputLatencyMs} ms). Toque para alternar`}
        title={`Saída de áudio: ${meta.label} (${outputLatencyMs} ms) — clique para alternar`}
        onClick={onToggleOutputProfile}
      >
        <span className="output-profile-dot" aria-hidden="true" />
        <span>{formatOutputProfileBadge(outputProfile, outputLatencyMs)}</span>
      </button>
      {onResyncSession ? (
        <button
          type="button"
          className={`resync-pill-btn${compactLabel ? " is-icon-compact" : ""}`}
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
          <span className="resync-pill-label">Re-sincronizar</span>
        </button>
      ) : null}
    </div>
  );
}
