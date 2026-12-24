import { useEffect, useState } from "react";
import type { RegionChoice } from "../region/region";
import { cloudflareGeo, detectRegion, regionFromLocale, type ResolvedRegion } from "../region/region";
import { learnLocalStorage } from "../learn/storage";

export function useRegion(explicit: RegionChoice): ResolvedRegion {
  const locale = typeof navigator === "undefined" ? "pt-BR" : navigator.language || "pt-BR";
  const [resolved, setResolved] = useState<ResolvedRegion>(() =>
    explicit === "auto"
      ? { region: regionFromLocale(locale), source: "locale", automatic: true }
      : { region: explicit, source: "profile", automatic: false },
  );
  useEffect(() => {
    let live = true;
    void detectRegion({
      explicit,
      storage: learnLocalStorage,
      lookup: cloudflareGeo(),
      locale,
    }).then((value) => {
      if (live) setResolved(value);
    });
    return () => {
      live = false;
    };
  }, [explicit, locale]);
  return resolved;
}
