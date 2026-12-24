import type { KeyValueStorage } from "../learn/storage";

export type RegionId = "brasil" | "portugal" | "outro";
export type RegionChoice = "auto" | RegionId;
export type RegionSource = "profile" | "geo" | "locale";

export type ResolvedRegion = {
  region: RegionId;
  source: RegionSource;
  /** True when the player did not pick a country by hand. */
  automatic: boolean;
};

export const REGION_LABEL: Record<RegionId, string> = {
  brasil: "Brasil",
  portugal: "Portugal",
  outro: "Outro",
};

export const GEO_STORAGE_KEY = "drumtrainner.geo.country";

export interface GeoLookup {
  country(): Promise<string | null>;
}

export function isRegionChoice(value: unknown): value is RegionChoice {
  return value === "auto" || value === "brasil" || value === "portugal" || value === "outro";
}

/** BR → Brasil, PT → Portugal, any other country code → Outro. Null when the code is unusable. */
export function regionFromCountry(country: string | null | undefined): RegionId | null {
  if (!country) return null;
  const code = country.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return null;
  if (code === "BR") return "brasil";
  if (code === "PT") return "portugal";
  return "outro";
}

/** pt-BR → Brasil, pt-PT → Portugal. Anything else, including bare `pt`, is Outro. */
export function regionFromLocale(locale: string): RegionId {
  const tag = locale.trim().toLowerCase().replace(/_/g, "-");
  if (tag === "pt-br" || tag.startsWith("pt-br-")) return "brasil";
  if (tag === "pt-pt" || tag.startsWith("pt-pt-")) return "portugal";
  return "outro";
}

/**
 * 1. An explicit profile choice always wins.
 * 2. A cached or freshly fetched country code.
 * 3. The browser locale when geo is missing or times out.
 * 4. Outro, which is what an unmatched locale resolves to.
 */
export async function detectRegion(input: {
  explicit: RegionChoice;
  storage: KeyValueStorage;
  lookup: GeoLookup;
  locale: string;
  timeoutMs?: number;
}): Promise<ResolvedRegion> {
  if (input.explicit !== "auto") {
    return { region: input.explicit, source: "profile", automatic: false };
  }
  const cached = input.storage.get(GEO_STORAGE_KEY);
  let country = cached && cached.trim() ? cached : null;
  if (!country) {
    country = await withTimeout(input.lookup.country(), input.timeoutMs ?? 1500);
    if (country && regionFromCountry(country)) input.storage.set(GEO_STORAGE_KEY, country.trim().toUpperCase());
  }
  const fromGeo = regionFromCountry(country);
  if (fromGeo) return { region: fromGeo, source: "geo", automatic: true };
  return { region: regionFromLocale(input.locale), source: "locale", automatic: true };
}

export function cloudflareGeo(fetchImpl: typeof fetch = fetch, timeoutMs = 1200): GeoLookup {
  return {
    async country() {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        const response = await fetchImpl("/api/geo", { signal: ctrl.signal, headers: { Accept: "application/json" } });
        if (!response.ok) return null;
        const body = (await response.json()) as { country?: unknown };
        return typeof body.country === "string" && body.country.trim() ? body.country : null;
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

function withTimeout(task: Promise<string | null>, ms: number): Promise<string | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    task.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
    );
  });
}
