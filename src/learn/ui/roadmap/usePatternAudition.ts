import { useCallback, useEffect, useRef, useState } from "react";
import type { GameEngine } from "../../../engine/GameEngine";
import type { RoadmapPatternNote } from "./roadmapModel";

export type PatternAuditionState = {
  isPlaying: boolean;
  activeStep: number | null;
  error: string | null;
  start: (pattern: readonly RoadmapPatternNote[], stepsPerBar: number, bpm: number) => void;
  stop: () => void;
};

/**
 * Auditions a 1-bar lesson pattern through the app's real AudioClock + Synth.
 * Tracks every scheduled interval and step-highlight timer so nothing leaks on stop or unmount.
 */
export function usePatternAudition(engine: Pick<GameEngine, "clock" | "synth">): PatternAuditionState {
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeStep, setActiveStep] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const intervalRef = useRef<number | null>(null);
  const stepTimersRef = useRef<Set<number>>(new Set());
  const nextTimeRef = useRef(0);
  const stepRef = useRef(0);
  const sessionTokenRef = useRef(0);

  const clearTimers = useCallback(() => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    for (const timerId of stepTimersRef.current) {
      window.clearTimeout(timerId);
    }
    stepTimersRef.current.clear();
  }, []);

  const stop = useCallback(() => {
    sessionTokenRef.current += 1;
    clearTimers();
    setIsPlaying(false);
    setActiveStep(null);
  }, [clearTimers]);

  const start = useCallback(
    (pattern: readonly RoadmapPatternNote[], stepsPerBar: number, bpm: number) => {
      stop();
      setError(null);
      if (!pattern.length) return;

      const token = sessionTokenRef.current;
      try {
        const ctx = engine.clock.ensure();
        const safeSteps = stepsPerBar > 0 ? stepsPerBar : 8;
        const safeBpm = bpm > 0 ? bpm : 80;
        const stepSec = (60 / safeBpm) * (4 / safeSteps);

        const beginLoop = () => {
          if (sessionTokenRef.current !== token) return;
          engine.synth.preloadSamples?.();
          stepRef.current = 0;
          nextTimeRef.current = ctx.currentTime + 0.05;
          setIsPlaying(true);

          const schedule = () => {
            if (sessionTokenRef.current !== token) return;
            const lookaheadSec = 0.12;
            while (nextTimeRef.current < ctx.currentTime + lookaheadSec) {
              const step = stepRef.current;
              const schedTime = nextTimeRef.current;

              for (const ev of pattern) {
                if (ev.step === step) {
                  engine.synth.hit(ev.pieceId, schedTime, ev.velocity, true, { isPreview: true });
                }
              }

              const delayMs = Math.max(0, (schedTime - ctx.currentTime) * 1000);
              const timerId = window.setTimeout(() => {
                stepTimersRef.current.delete(timerId);
                if (sessionTokenRef.current === token) {
                  setActiveStep(step);
                }
              }, delayMs);
              stepTimersRef.current.add(timerId);

              stepRef.current = (step + 1) % safeSteps;
              nextTimeRef.current += stepSec;
            }
          };

          schedule();
          intervalRef.current = window.setInterval(schedule, 25);
        };

        if (ctx.state === "suspended") {
          void ctx.resume().then(beginLoop).catch(() => {
            if (sessionTokenRef.current === token) {
              setError("Não foi possível iniciar o áudio neste navegador.");
              stop();
            }
          });
        } else {
          beginLoop();
        }
      } catch {
        setError("Não foi possível iniciar o áudio neste navegador.");
        stop();
      }
    },
    [engine, stop],
  );

  useEffect(() => () => stop(), [stop]);

  return { isPlaying, activeStep, error, start, stop };
}
