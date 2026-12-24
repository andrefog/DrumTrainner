import { useEffect, useState, type ReactNode } from "react";
import { FESTIVITIES_ENABLED, seasonalById, type FestivityId } from "./registry";
import type { DecorProps } from "./types";
import "./seasonal.css";

export function SeasonalLayer({ id, subtle, still }: { id: FestivityId | null; subtle: boolean; still: boolean }) {
  const decor = useFestiveDecor(FESTIVITIES_ENABLED ? id : null);
  if (!FESTIVITIES_ENABLED || !id || !decor) return null;
  return decor({ subtle, still });
}

function useFestiveDecor(id: FestivityId | null): ((props: DecorProps) => ReactNode) | null {
  const [loaded, setLoaded] = useState<{ id: FestivityId; render: (props: DecorProps) => ReactNode } | null>(null);
  useEffect(() => {
    if (!id) return;
    const theme = seasonalById(id);
    if (!theme) return;
    let live = true;
    void theme.load().then((mod) => {
      if (!live) return;
      const render = mod.default;
      setLoaded({ id, render: (props) => render(props) });
    });
    return () => {
      live = false;
    };
  }, [id]);
  if (!id || loaded?.id !== id) return null;
  return loaded.render;
}
