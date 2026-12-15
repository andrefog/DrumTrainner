import { useEffect, useRef, useState } from "react";
import { defaultPane, fitsSideBySide, paneAfterResize, stageAxis, toggleSheet, type StagePane } from "./stagePane";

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
  const wideRef = useRef(wide);
  useEffect(() => {
    const next = paneAfterResize(wideRef.current, wide, pane);
    wideRef.current = wide;
    if (next !== pane) setPane(next);
  }, [wide, pane]);
  return {
    wide,
    axis: stageAxis(viewport.w, viewport.h),
    pane,
    toggle: () => setPane((current) => toggleSheet(current)),
  };
}
