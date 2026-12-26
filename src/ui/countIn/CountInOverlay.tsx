import { useEffect, useRef, useState } from "react";
import type { CountInView } from "../../train/countIn";
import { countInPose } from "../../train/countInPose";
import { SantaHat } from "../../seasonal/SantaHat";
import { CountCharacter } from "./characters";
import type { CountCharacterId } from "./cast";
import { useCastSheet } from "./useCastSheet";

export function CountInOverlay({
  view,
  clock,
  character,
  animate,
  accessory = null,
}: {
  view: CountInView;
  clock: { now(): number; effectiveNow?(): number };
  character: CountCharacterId | null;
  animate: boolean;
  accessory?: "hat" | null;
}) {
  const root = useRef<HTMLDivElement>(null);
  const number = useRef<HTMLParagraphElement>(null);
  const reduced = useReducedMotion();
  const sheet = useCastSheet(animate && character ? character : null);
  useEffect(() => {
    const node = root.current;
    const label = number.current;
    if (!node || !label) return;
    let frame = 0;
    let shown = "";
    const tick = () => {
      const now = clock.effectiveNow ? clock.effectiveNow() : clock.now();
      const pose = countInPose(now, view);
      node.style.opacity = String(pose.opacity);
      if (animate && !reduced) {
        node.style.setProperty("--stick", pose.closure.toFixed(3));
        node.style.setProperty("--bang", pose.headbang.toFixed(3));
      }
      if (shown !== pose.label) {
        shown = pose.label;
        label.textContent = pose.label;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [animate, clock, reduced, view]);

  const showCharacter = animate && character != null && sheet != null;
  return (
    <div
      ref={root}
      className={`count-overlay${showCharacter ? "" : " is-plain"}${reduced ? " is-reduced" : ""}`}
      data-character={showCharacter ? character : "none"}
      data-count-style={view.style}
    >
      {showCharacter ? (
        <div className="count-figure">
          <CountCharacter id={character} sheet={sheet} />
          {accessory === "hat" ? <SantaHat /> : null}
        </div>
      ) : null}
      <p ref={number} className="count-num" aria-live="polite" />
    </div>
  );
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setReduced(media.matches);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);
  return reduced;
}
