import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CALIBRATION_BPM,
  CALIBRATION_CLICKS,
  CALIBRATION_MIN_VALID_SAMPLES,
  calibrationVisualPulseAt,
  matchCalibrationTapDeltaMs,
  summarizeCalibrationSamples,
  type AudioOutputProfileId,
  type BrowserAudioLatencyInfo,
  AUDIO_OUTPUT_PROFILE_META,
} from "../../audio/outputLatency";
import type { InputSource } from "../../input/hitAudio";

export type CalibrationHost = {
  getBrowserLatencyInfo(): BrowserAudioLatencyInfo;
  getAudioTimeSec(): number | null;
  scheduleCalibrationClicks(
    bpm?: number,
    count?: number,
  ): Promise<{ clickTimesSec: number[]; nowSec: number } | null>;
  subscribeCalibrationHits(
    onTap: (audioTimeSec: number, source: InputSource) => void,
  ): () => void;
};

type Phase = "idle" | "running" | "done";

export function LatencyCalibrator({
  profile,
  currentLatencyMs,
  host,
  onApply,
  onClose,
}: {
  profile: AudioOutputProfileId;
  currentLatencyMs: number;
  host: CalibrationHost;
  onApply: (latencyMs: number) => void;
  onClose: () => void;
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [samples, setSamples] = useState<number[]>([]);
  const [activeBeat, setActiveBeat] = useState(0);
  const [pulse, setPulse] = useState(0);
  const [tapFlash, setTapFlash] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clickTimesRef = useRef<number[]>([]);
  const recordedClicksRef = useRef<Set<number>>(new Set());
  const currentLatencyRef = useRef(currentLatencyMs);
  currentLatencyRef.current = currentLatencyMs;
  const flashTimerRef = useRef<number>(0);

  const summary = useMemo(() => summarizeCalibrationSamples(samples), [samples]);

  const registerTap = useCallback((audioTimeSec: number) => {
    const clicks = clickTimesRef.current;
    if (!clicks.length) return;
    const match = matchCalibrationTapDeltaMs(audioTimeSec, clicks, currentLatencyRef.current);
    if (!match) return;
    if (recordedClicksRef.current.has(match.clickIndex)) return;
    recordedClicksRef.current.add(match.clickIndex);
    setSamples((prev) => [...prev, match.deltaMs]);
    setTapFlash(true);
    window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => setTapFlash(false), 110);
  }, []);

  const startSequence = useCallback(async () => {
    setError(null);
    setSamples([]);
    setActiveBeat(0);
    setPulse(0);
    recordedClicksRef.current.clear();
    const scheduled = await host.scheduleCalibrationClicks(CALIBRATION_BPM, CALIBRATION_CLICKS);
    if (!scheduled) {
      setError("Não foi possível iniciar o áudio. Toque em Iniciar novamente.");
      setPhase("idle");
      return;
    }
    clickTimesRef.current = scheduled.clickTimesSec;
    setPhase("running");
  }, [host]);

  // Start immediately when opening the calibrator panel
  useEffect(() => {
    void startSequence();
    return () => {
      window.clearTimeout(flashTimerRef.current);
    };
  }, [startSequence]);

  // Capture MIDI pad hits and Spacebar while calibration is running
  useEffect(() => {
    if (phase !== "running") return;
    const unsubMidi = host.subscribeCalibrationHits((audioTimeSec) => {
      registerTap(audioTimeSec);
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== "Space" || event.repeat) return;
      event.preventDefault();
      event.stopPropagation();
      const t = host.getAudioTimeSec();
      if (t != null) registerTap(t);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      unsubMidi();
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [host, phase, registerTap]);

  // Drive compensated visual pulse and auto-finish after the 8th click + trailing latency window
  useEffect(() => {
    if (phase !== "running") return;
    let frame = 0;
    const tick = () => {
      const clicks = clickTimesRef.current;
      const nowSec = host.getAudioTimeSec();
      if (nowSec != null && clicks.length > 0) {
        const compNow = nowSec - currentLatencyRef.current / 1000;
        const visual = calibrationVisualPulseAt(compNow, clicks);
        setPulse(visual.intensity);
        setActiveBeat(visual.activeClickIndex + 1);
        const lastClick = clicks[clicks.length - 1];
        const endSec = lastClick + Math.max(0.75, Math.max(0, currentLatencyRef.current) / 1000 + 0.55);
        if (nowSec >= endSec) {
          setPulse(0);
          setPhase("done");
          return;
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [host, phase]);

  const handleManualTap = () => {
    if (phase !== "running") return;
    const t = host.getAudioTimeSec();
    if (t != null) registerTap(t);
  };

  const profileLabel = AUDIO_OUTPUT_PROFILE_META[profile].label;

  return (
    <div className="gset-calibrator" data-calibrator-phase={phase} role="region" aria-label="Calibrador de latência">
      <div className="gset-calibrator-head">
        <div>
          <strong>Calibrar {profileLabel}</strong>
          <small>
            Toque junto com os {CALIBRATION_CLICKS} cliques ({CALIBRATION_BPM} BPM) usando um pad MIDI, a barra de espaço ou o botão abaixo.
          </small>
        </div>
        <button
          type="button"
          className="gset-btn is-compact"
          aria-label="Fechar calibrador"
          onClick={onClose}
        >
          Fechar
        </button>
      </div>

      {error ? <p className="gset-feedback is-error" role="alert">{error}</p> : null}

      <div className="gset-calibrator-stage">
        <div
          className={`gset-calibrator-orb${tapFlash ? " is-hit" : ""}`}
          style={{
            transform: `scale(${(1 + pulse * 0.24).toFixed(3)})`,
            opacity: 0.55 + pulse * 0.45,
          }}
          aria-hidden="true"
        >
          <span>{phase === "running" ? `${Math.max(0, activeBeat)}/${CALIBRATION_CLICKS}` : "OK"}</span>
        </div>

        <div className="gset-calibrator-dots" aria-label={`Progresso: ${samples.length} de ${CALIBRATION_CLICKS} batidas`}>
          {Array.from({ length: CALIBRATION_CLICKS }, (_, idx) => {
            const passed = idx < activeBeat;
            const hit = idx < samples.length;
            return (
              <span
                key={idx}
                className={`gset-calibrator-dot${passed ? " is-passed" : ""}${hit ? " is-captured" : ""}`}
              />
            );
          })}
        </div>
      </div>

      {phase === "running" ? (
        <div className="gset-calibrator-actions">
          <button
            type="button"
            className="gset-btn is-accent gset-calibrator-tap"
            onPointerDown={(event) => {
              event.preventDefault();
              handleManualTap();
            }}
          >
            Bater no clique ({samples.length}/{CALIBRATION_CLICKS}) · Espaço ou Pad MIDI
          </button>
        </div>
      ) : null}

      {phase === "done" ? (
        <div className="gset-calibrator-result" role="status">
          {summary.suggestedMs !== null ? (
            <>
              <div className="gset-calibrator-summary">
                <span>Valor sugerido</span>
                <strong>{summary.suggestedMs} ms</strong>
                <small>
                  {summary.keptSamplesMs.length} batidas válidas
                  {summary.discardedSamplesMs.length > 0
                    ? ` · ${summary.discardedSamplesMs.length} fora do padrão descartada(s)`
                    : ""}
                  {summary.spreadMs != null ? ` · variação ±${summary.spreadMs} ms` : ""}
                </small>
              </div>
              <div className="gset-action-row">
                <button
                  type="button"
                  className="gset-btn is-accent"
                  onClick={() => {
                    onApply(summary.suggestedMs!);
                    onClose();
                  }}
                >
                  Aplicar ({summary.suggestedMs} ms)
                </button>
                <button type="button" className="gset-btn" onClick={() => void startSequence()}>
                  Repetir
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="gset-inline-note">
                Foram capturadas apenas {samples.length} batida(s). Precisamos de pelo menos{" "}
                {CALIBRATION_MIN_VALID_SAMPLES} batidas no ritmo para calcular a média.
              </p>
              <div className="gset-action-row">
                <button type="button" className="gset-btn is-accent" onClick={() => void startSequence()}>
                  Tentar novamente
                </button>
              </div>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
