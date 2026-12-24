import { describe, expect, it } from "vitest";
import { MemoryStorage } from "../learn/storage";
import { detectRegion, GEO_STORAGE_KEY, regionFromCountry, regionFromLocale, type GeoLookup } from "./region";

describe("region resolution", () => {
  it("maps country codes and locales", () => {
    expect(regionFromCountry("br")).toBe("brasil");
    expect(regionFromCountry("PT")).toBe("portugal");
    expect(regionFromCountry("US")).toBe("outro");
    expect(regionFromCountry("")).toBeNull();
    expect(regionFromLocale("pt-BR")).toBe("brasil");
    expect(regionFromLocale("pt_PT")).toBe("portugal");
    expect(regionFromLocale("en-US")).toBe("outro");
  });

  it("prefers the profile, then the endpoint, then the locale", async () => {
    const storage = new MemoryStorage();
    let calls = 0;
    const lookup: GeoLookup = {
      async country() {
        calls += 1;
        return "BR";
      },
    };
    const geo = await detectRegion({ explicit: "auto", storage, lookup, locale: "en-US" });
    expect(geo).toEqual({ region: "brasil", source: "geo", automatic: true });
    expect(storage.get(GEO_STORAGE_KEY)).toBe("BR");
    const again = await detectRegion({ explicit: "auto", storage, lookup, locale: "en-US" });
    expect(again.source).toBe("geo");
    expect(calls).toBe(1);

    const forced = await detectRegion({ explicit: "portugal", storage, lookup, locale: "pt-BR" });
    expect(forced).toEqual({ region: "portugal", source: "profile", automatic: false });

    const down: GeoLookup = { country: async () => null };
    const fromLocale = await detectRegion({
      explicit: "auto",
      storage: new MemoryStorage(),
      lookup: down,
      locale: "pt-PT",
    });
    expect(fromLocale).toEqual({ region: "portugal", source: "locale", automatic: true });

    const hung: GeoLookup = { country: () => new Promise(() => undefined) };
    const timed = await detectRegion({
      explicit: "auto",
      storage: new MemoryStorage(),
      lookup: hung,
      locale: "en-US",
      timeoutMs: 20,
    });
    expect(timed).toEqual({ region: "outro", source: "locale", automatic: true });
  });
});
