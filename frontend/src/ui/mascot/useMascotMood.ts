import { useEffect, useRef, useState } from "react";
import { initialMood, stepMood, type MascotExpression } from "./mood";

/** Expression for the mascot picked for this song. A miss holds for about 2s. */
export function useMascotMood(songKey: string, accuracy: number, graded: number, misses: number): MascotExpression {
  const clock = useRef(initialMood());
  const song = useRef(songKey);
  const latest = useRef({ accuracy, graded, misses });
  const [shown, setShown] = useState<MascotExpression>("normal");

  useEffect(() => {
    latest.current = { accuracy, graded, misses };
    if (song.current !== songKey) {
      song.current = songKey;
      clock.current = initialMood();
    }
    const apply = (now: number) => {
      const next = stepMood(
        clock.current,
        now,
        latest.current.accuracy,
        latest.current.graded,
        latest.current.misses,
      );
      clock.current = next;
      setShown((prev) => (prev === next.shown ? prev : next.shown));
      return next;
    };
    const next = apply(performance.now());
    if (next.shown !== "frustrated") return;
    const wait = Math.max(0, next.holdUntil - performance.now());
    const timer = window.setTimeout(() => apply(performance.now()), wait);
    return () => window.clearTimeout(timer);
  }, [songKey, accuracy, graded, misses]);

  return shown;
}
