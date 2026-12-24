import { useEffect, useRef, useState } from "react";
import { METER_START, initialMeter, initialMood, stepMeter, stepMood, type MascotExpression } from "./mood";

export type MascotMood = {
  expression: MascotExpression;
  /** 0–100 gain/loss meter. The face and the combo bar both read this. */
  meter: number;
};

/** Expression for this song. Hits and misses move one meter that starts at 50. */
export function useMascotMood(songKey: string, hits: number, misses: number): MascotMood {
  const clock = useRef(initialMood());
  const meter = useRef(initialMeter());
  const song = useRef(songKey);
  const latest = useRef({ hits, misses });
  const [view, setView] = useState<MascotMood>({ expression: "normal", meter: METER_START });

  useEffect(() => {
    latest.current = { hits, misses };
    if (song.current !== songKey) {
      song.current = songKey;
      clock.current = initialMood();
      meter.current = initialMeter();
    }
    const apply = (now: number) => {
      meter.current = stepMeter(meter.current, latest.current.hits, latest.current.misses);
      const next = stepMood(clock.current, now, meter.current.value, latest.current.misses);
      clock.current = next;
      const value = meter.current.value;
      setView((prev) => (prev.expression === next.shown && prev.meter === value ? prev : { expression: next.shown, meter: value }));
      return next;
    };
    const next = apply(performance.now());
    if (next.shown !== "frustrated") return;
    const wait = Math.max(0, next.holdUntil - performance.now());
    const timer = window.setTimeout(() => apply(performance.now()), wait);
    return () => window.clearTimeout(timer);
  }, [songKey, hits, misses]);

  return view;
}
