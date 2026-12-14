import { useEffect, useState } from "react";
import { cyclePane, defaultPane, fitsSideBySide, stageAxis, type StagePane } from "./stagePane";

export function useViewport() {
  const [size, setSize] = useState(() => ({
    w: typeof window === "undefined" ? 1280 : window.innerWidth,
    h: typeof window === "undefined" ? 800 : window.innerHeight,
  }));
  useEffect(() => {
    const read = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    read();
    window.addEventListener("resize", read);
    return () => window.removeEventListener("resize", read);
  }, []);
  return size;
}

export function useStagePane() {
  const viewport = useViewport();
  const wide = fitsSideBySide(viewport.w, viewport.h);
  const [pane, setPane] = useState<StagePane>(() =>
    defaultPane(typeof window === "undefined" ? 1280 : window.innerWidth, typeof window === "undefined" ? 800 : window.innerHeight),
  );
  return {
    wide,
    axis: stageAxis(viewport.w, viewport.h),
    pane: wide ? "both" : pane,
    cycle: () => setPane((current) => cyclePane(current)),
  };
}
