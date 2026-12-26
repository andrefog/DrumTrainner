import { useCallback, useEffect, useRef, useState } from "react";
import {
  AUDIO_OUTPUT_PROFILE_META,
  SESSION_SYNC_LISTEN_BEATS,
  SESSION_SYNC_MIN_VALID_TAPS,
  SESSION_SYNC_TAP_BEATS,
  clampSessionSyncBpm,
  evaluateSessionSyncResult,
  matchSessionSyncTapDeltaMs,
  type AudioOutputProfileId,
  type SessionSyncSchedule,
  type SessionSyncVerdict,
} from "../audio/outputLatency";
import type { InputSource } from "../input/hitAudio";

export type SessionSyncHost = {
  getAudioTimeSec(): number | null;
  scheduleSessionSyncClicks(
    bpm?: number,
  ): Promise<{ schedule: SessionSyncSchedule; nowSec: number } | null>;
  subscribeCalibrationHits(
    onTap: (audioTimeSec: number, source: InputSource) => void,
  ): () => void;
  setTemporaryPadMute(on: boolean): void;
};

type OverlayPhase = "starting" | "listen" | "tap" | "insufficient";

/**
 * Compact 2-bar (1-2-3-4 listen → 1-2-3-4 tap) Session Sync overlay.
 * Measures raw output latency against `AudioContext.currentTime` (without applying old latency),
 * mutes live app pad return during the sequence to prevent Bluetooth double-echo, and finishes
 * cleanly without disturbing normal count-ins.
 */
export function SessionSyncOverlay({
  profile,
  savedLatencyMs,
  suggestedBpm,
  host,
  onComplete,
  onSkip,
}: {
  profile: AudioOutputProfileId;
  savedLatencyMs: number;
  suggestedBpm?: number;
  host: SessionSyncHost;
  onComplete: (verdict: Extract<SessionSyncVerdict, { status: "ok_keep" | "updated" }>) => void;
  onSkip: () => void;
}) {
  const bpm = clampSessionSyncBpm(suggestedBpm);
  const [phase, setPhase] = useState<OverlayPhase>("starting");
  const [beatNumber, setBeatNumber] = useState(0);
  const [flash, setFlash] = useState(false);
  const [tapCount, setTapCount] = useState(0);
  const [tapFlash, setTapFlash] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const scheduleRef = useRef<SessionSyncSchedule | null>(null);
  const recordedIndicesRef = useRef<Set<number>>(new Set());
  const samplesRef = useRef<number[]>([]);
  const finishedRef = useRef(false);
  const flashTimerRef = useRef<number>(0);
  const tapFlashTimerRef = useRef<number>(0);
  const savedLatencyRef = useRef(savedLatencyMs);
  savedLatencyRef.current = savedLatencyMs;
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  // Mute internal pad feedback while the sync overlay is active (prevents Bluetooth double-echo)
  useEffect(() => {
    host.setTemporaryPadMute(true);
    return () => {
      host.setTemporaryPadMute(false);
      window.clearTimeout(flashTimerRef.current);
      window.clearTimeout(tapFlashTimerRef.current);
    };
  }, [host]);

  const startSequence = useCallback(async () => {
    setError(null);
    setPhase("starting");
    setBeatNumber(0);
    setTapCount(0);
    recordedIndicesRef.current.clear();
    samplesRef.current = [];
    finishedRef.current = false;

    const res = await host.scheduleSessionSyncClicks(bpm);
    if (!res) {
      setError("Não foi possível iniciar o áudio. Toque em Tentar de novo.");
      setPhase("insufficient");
      return;
    }
    scheduleRef.current = res.schedule;
    setPhase("listen");
  }, [bpm, host]);

  useEffect(() => {
    void startSequence();
  }, [startSequence]);

  const registerTap = useCallback((audioTimeSec: number) => {
    const sched = scheduleRef.current;
    if (!sched || finishedRef.current) return;
    // Ignore taps during Bar 1 ("Ouça o pulso") — only accept taps inside Bar 2 capture window
    const match = matchSessionSyncTapDeltaMs(
      audioTimeSec,
      sched.tapClicksSec,
      recordedIndicesRef.current,
      savedLatencyRef.current,
    );
    if (!match) return;
    recordedIndicesRef.current.add(match.clickIndex);
    samplesRef.current.push(match.deltaMs);
    setTapCount(samplesRef.current.length);
    setTapFlash(true);
    window.clearTimeout(tapFlashTimerRef.current);
    tapFlashTimerRef.current = window.setTimeout(() => setTapFlash(false), 110);
  }, []);

  // Capture MIDI pad hits + Spacebar + Escape (skip)
  useEffect(() => {
    if (phase !== "listen" && phase !== "tap") return;
    const unsubMidi = host.subscribeCalibrationHits((audioTimeSec) => {
      registerTap(audioTimeSec);
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === "Escape") {
        event.preventDefault();
        onSkip();
        return;
      }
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
  }, [host, onSkip, phase, registerTap]);

  // Visual 1-2-3-4 pulse synchronized to raw AudioContext clicks + automatic completion after Bar 2
  useEffect(() => {
    if (phase !== "listen" && phase !== "tap") return;
    let frame = 0;
    let lastClickIdx = -1;

    const tick = () => {
      const sched = scheduleRef.current;
      const nowSec = host.getAudioTimeSec();
      if (sched && nowSec != null && !finishedRef.current) {
        const all = sched.allClicksSec;
        let curIdx = -1;
        for (let i = 0; i < all.length; i++) {
          if (nowSec >= all[i] - 0.015) curIdx = i;
        }
        if (curIdx !== lastClickIdx && curIdx >= 0) {
          lastClickIdx = curIdx;
          const isTapBar = curIdx >= SESSION_SYNC_LISTEN_BEATS;
          setPhase(isTapBar ? "tap" : "listen");
          setBeatNumber((curIdx % 4) + 1);
          setFlash(true);
          window.clearTimeout(flashTimerRef.current);
          flashTimerRef.current = window.setTimeout(() => setFlash(false), 150);
        }

        // Wait until 750ms after the 4th tap click so Bluetooth taps up to +700ms are captured
        const lastTapClick = sched.tapClicksSec[sched.tapClicksSec.length - 1];
        if (nowSec >= lastTapClick + 0.78) {
          finishedRef.current = true;
          const verdict = evaluateSessionSyncResult(samplesRef.current, savedLatencyRef.current);
          if (verdict.status === "insufficient") {
            setPhase("insufficient");
          } else {
            onCompleteRef.current(verdict);
          }
          return;
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [host, phase]);

  const meta = AUDIO_OUTPUT_PROFILE_META[profile];

  return (
    <div
      className="session-sync-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="session-sync-title"
      data-screen="session-sync"
      data-phase={phase}
    >
      <div className="session-sync-card">
        <header className="session-sync-head">
          <div>
            <h2 id="session-sync-title" className="session-sync-title">
              Sincronia da sessão
            </h2>
            <span className="session-sync-sub">
              {meta.label} · {bpm} BPM
            </span>
          </div>
          <button
            type="button"
            className="session-sync-skip"
            onClick={onSkip}
          >
            Pular
          </button>
        </header>

        {error ? (
          <p className="session-sync-error" role="alert">
            {error}
          </p>
        ) : null}

        {phase === "insufficient" ? (
          <div className="session-sync-retry">
            <p>
              Capturamos apenas <strong>{tapCount}</strong> de {SESSION_SYNC_TAP_BEATS} batidas (mínimo {SESSION_SYNC_MIN_VALID_TAPS}).
            </p>
            <div className="session-sync-actions">
              <button
                type="button"
                className="session-sync-btn is-primary"
                onClick={() => void startSequence()}
              >
                Tentar de novo
              </button>
              <button type="button" className="session-sync-btn" onClick={onSkip}>
                Pular (usar {savedLatencyMs} ms)
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className={`session-sync-banner is-${phase}`} role="status" aria-live="polite">
              {phase === "tap" ? "🥁 Bata junto! (1 - 2 - 3 - 4)" : "🎧 Ouça o pulso (1 - 2 - 3 - 4)"}
            </div>

            <div className="session-sync-stage">
              <div
                className={`session-sync-number${flash ? " is-flash" : ""}${tapFlash ? " is-hit" : ""}`}
                aria-live="assertive"
              >
                {beatNumber > 0 ? beatNumber : "…"}
              </div>
              <div className="session-sync-dots" aria-label={`Batidas capturadas: ${tapCount} de ${SESSION_SYNC_TAP_BEATS}`}>
                {Array.from({ length: SESSION_SYNC_TAP_BEATS }, (_, idx) => (
                  <span
                    key={idx}
                    className={`session-sync-dot${idx < tapCount ? " is-captured" : ""}`}
                  />
                ))}
              </div>
            </div>

            <button
              type="button"
              className={`session-sync-tap-btn${phase === "tap" ? " is-ready" : ""}`}
              disabled={phase !== "tap"}
              onPointerDown={(event) => {
                event.preventDefault();
                if (phase !== "tap") return;
                const t = host.getAudioTimeSec();
                if (t != null) registerTap(t);
              }}
            >
              {phase === "tap"
                ? `Bater junto (${tapCount}/${SESSION_SYNC_TAP_BEATS}) · Pad MIDI / Espaço / Toque`
                : "Escute os 4 primeiros cliques…"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
