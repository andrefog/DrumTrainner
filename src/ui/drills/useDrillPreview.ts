import { useCallback, useEffect, useRef, useState } from "react";
import { shouldScheduleFlamHit } from "../../audio/Synth";
import type { GameEngine } from "../../engine/GameEngine";
import type { DrillItem } from "./drillsModel";

const LOOKAHEAD_SEC = 0.12;
const MIN_PREVIEW_BPM = 45;
const MAX_PREVIEW_BPM = 180;

export type DrillPreviewController = {
  previewDrill: DrillItem | null;
  previewBpm: number;
  activeBeat: number;
  start: (drill: DrillItem, customBpm?: number) => void;
  setBpm: (nextBpm: number) => void;
  stop: () => void;
};

/**
 * Shared drill audio preview hook backed by the app's real AudioClock + Synth.
 * Uses requestAnimationFrame + AudioContext.currentTime lookahead scheduling
 * (zero setInterval and zero Date.now() for note timing) and guarantees only 1 active preview.
 */
export function useDrillPreview(engine: Pick<GameEngine, "clock" | "synth">): DrillPreviewController {
  const [previewDrill, setPreviewDrill] = useState<DrillItem | null>(null);
  const [previewBpm, setPreviewBpm] = useState<number>(90);
  const [activeBeat, setActiveBeat] = useState<number>(0);

  const rafRef = useRef<number>(0);
  const tokenRef = useRef<number>(0);
  const activeDrillRef = useRef<DrillItem | null>(null);
  const bpmRef = useRef<number>(90);
  const loopOriginTimeRef = useRef<number>(0);
  const scheduledCyclesRef = useRef<number>(0);
  const lastScheduledTimeRef = useRef<number>(-1);
  const lastBeatRef = useRef<number>(-1);

  const stop = useCallback(() => {
    tokenRef.current += 1;
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    activeDrillRef.current = null;
    lastScheduledTimeRef.current = -1;
    lastBeatRef.current = -1;
    setPreviewDrill(null);
    setActiveBeat(0);
  }, []);

  const launchLoop = useCallback(
    (drill: DrillItem, targetBpm: number) => {
      tokenRef.current += 1;
      const token = tokenRef.current;
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }

      const clampedBpm = Math.min(MAX_PREVIEW_BPM, Math.max(MIN_PREVIEW_BPM, Math.round(targetBpm)));
      activeDrillRef.current = drill;
      bpmRef.current = clampedBpm;
      setPreviewDrill(drill);
      setPreviewBpm(clampedBpm);

      let ctx: AudioContext;
      try {
        ctx = engine.clock.ensure();
      } catch {
        stop();
        return;
      }

      const notes = drill.barNotes;
      const barQuarters = Math.max(1, drill.quarters);
      const beatMapped = notes.map((note) => ({
        piece: note.piece,
        beat: note.t,
        graceHand: note.graceHand,
      }));
      const flamFlags = beatMapped.map((entry) => shouldScheduleFlamHit(beatMapped, entry));

      const begin = () => {
        if (tokenRef.current !== token) return;
        engine.synth.preloadSamples?.();
        const barSec = (60 / bpmRef.current) * barQuarters;
        loopOriginTimeRef.current = ctx.currentTime + 0.04;
        scheduledCyclesRef.current = 0;
        lastScheduledTimeRef.current = loopOriginTimeRef.current - 1e-4;
        lastBeatRef.current = -1;

        const tick = () => {
          if (tokenRef.current !== token) return;
          const now = ctx.currentTime;
          const horizon = now + LOOKAHEAD_SEC;

          // Schedule every cycle whose start falls within the lookahead window
          while (loopOriginTimeRef.current + scheduledCyclesRef.current * barSec < horizon) {
            const cycleStart = loopOriginTimeRef.current + scheduledCyclesRef.current * barSec;
            for (let i = 0; i < notes.length; i++) {
              const note = notes[i];
              const noteTime = cycleStart + (note.t / barQuarters) * barSec;
              if (noteTime > lastScheduledTimeRef.current && noteTime < horizon) {
                engine.synth.hit(note.piece, noteTime, note.vel ?? 100, true, {
                  flam: flamFlags[i],
                  isPreview: true,
                });
              }
            }
            if (cycleStart + barSec < horizon) {
              scheduledCyclesRef.current += 1;
            } else {
              break;
            }
          }
          lastScheduledTimeRef.current = Math.max(lastScheduledTimeRef.current, horizon - 1e-6);

          // Derive current beat indicator directly from AudioContext.currentTime
          if (now >= loopOriginTimeRef.current) {
            const elapsedInBar = (now - loopOriginTimeRef.current) % barSec;
            const beatCount = Math.max(1, Math.round(barQuarters));
            const currentBeat = Math.min(beatCount - 1, Math.floor((elapsedInBar / barSec) * beatCount));
            if (currentBeat !== lastBeatRef.current) {
              lastBeatRef.current = currentBeat;
              setActiveBeat(currentBeat);
            }
          }

          rafRef.current = window.requestAnimationFrame(tick);
        };

        rafRef.current = window.requestAnimationFrame(tick);
      };

      if (ctx.state === "suspended") {
        void ctx.resume().then(begin).catch(() => {
          if (tokenRef.current === token) stop();
        });
      } else {
        begin();
      }
    },
    [engine.clock, engine.synth, stop],
  );

  const start = useCallback(
    (drill: DrillItem, customBpm?: number) => {
      launchLoop(drill, customBpm ?? drill.bpm);
    },
    [launchLoop],
  );

  const setBpm = useCallback(
    (nextBpm: number) => {
      const current = activeDrillRef.current;
      if (!current) return;
      launchLoop(current, nextBpm);
    },
    [launchLoop],
  );

  useEffect(() => () => stop(), [stop]);

  return { previewDrill, previewBpm, activeBeat, start, setBpm, stop };
}
