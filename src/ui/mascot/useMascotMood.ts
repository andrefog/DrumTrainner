import { useEffect, useRef, useState } from "react";
import {
  METER_START,
  MOOD_MIN_JUDGED,
  MOOD_WINDOW_SEC,
  initialMood,
  initialRollingMood,
  stepMood,
  stepRollingMoodWindow,
  type MascotExpression,
} from "./mood";

export type MascotMood = {
  expression: MascotExpression;
  /** 0–100 rolling recent accuracy percentage (last 30s of song time). */
  meter: number;
};

export type MascotMoodInput = {
  songKey: string;
  perfect: number;
  good: number;
  poor?: number;
  miss: number;
  /** Current musical time in seconds (`audioSec` / `effectiveNow` — never `Date.now()`). */
  songTimeSec: number;
  /** Optional reset counter incremented on seek, restart, or song change. */
  resetNonce?: number;
  windowSec?: number;
  minJudged?: number;
};

/**
 * Live gameplay mascot mood driven by a 30-second musical-time sliding window.
 * - Reuses the exact existing `meterExpression` percentage thresholds and 2s miss reaction.
 * - Uses only musical time (`songTimeSec`), so pausing never expires the window.
 * - Keeps the neutral initial mood (`normal` / 50) while fewer than 8 judged notes exist in the window.
 * - Clears automatically on song switch, restart, or seek (`resetNonce`).
 */
export function useMascotMood(input: MascotMoodInput): MascotMood {
  const {
    songKey,
    perfect,
    good,
    poor = 0,
    miss,
    songTimeSec,
    resetNonce = 0,
    windowSec = MOOD_WINDOW_SEC,
    minJudged = MOOD_MIN_JUDGED,
  } = input;

  const moodClock = useRef(initialMood());
  const rolling = useRef(initialRollingMood());
  const sessionTag = useRef(`${songKey}|${resetNonce}`);
  const latest = useRef({ perfect, good, poor, miss, songTimeSec, windowSec, minJudged });
  const [view, setView] = useState<MascotMood>({ expression: "normal", meter: METER_START });

  useEffect(() => {
    latest.current = { perfect, good, poor, miss, songTimeSec, windowSec, minJudged };
    const nextTag = `${songKey}|${resetNonce}`;
    if (sessionTag.current !== nextTag) {
      sessionTag.current = nextTag;
      moodClock.current = { ...initialMood(), seenMisses: miss };
      rolling.current = {
        ...initialRollingMood(),
        seenPerfect: perfect,
        seenGood: good,
        seenPoor: poor,
        seenMiss: miss,
        lastSongSec: songTimeSec,
      };
    }

    const apply = (wallNow: number) => {
      const cur = latest.current;
      const stepped = stepRollingMoodWindow(
        rolling.current,
        {
          songSec: cur.songTimeSec,
          perfect: cur.perfect,
          good: cur.good,
          poor: cur.poor,
          miss: cur.miss,
        },
        { windowSec: cur.windowSec, minJudged: cur.minJudged },
      );
      rolling.current = stepped.state;

      if (!stepped.view.hasEnoughSamples) {
        // Initial guard (< 8 judged notes in window): stay neutral without sudden drops on an early miss.
        moodClock.current = {
          ...initialMood(),
          seenMisses: cur.miss,
        };
        setView((prev) =>
          prev.expression === "normal" && prev.meter === METER_START
            ? prev
            : { expression: "normal", meter: METER_START },
        );
        return moodClock.current;
      }

      const next = stepMood(moodClock.current, wallNow, stepped.view.meter, cur.miss);
      moodClock.current = next;
      const meter = stepped.view.meter;
      setView((prev) =>
        prev.expression === next.shown && prev.meter === meter
          ? prev
          : { expression: next.shown, meter },
      );
      return next;
    };

    const next = apply(performance.now());
    if (next.shown !== "frustrated") return;
    const wait = Math.max(0, next.holdUntil - performance.now());
    const timer = window.setTimeout(() => apply(performance.now()), wait);
    return () => window.clearTimeout(timer);
  }, [songKey, resetNonce, perfect, good, poor, miss, songTimeSec, windowSec, minJudged]);

  return view;
}
