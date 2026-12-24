import type { StemId } from "../types/score";

export type BandId = "vocals" | "other" | "bass";

export type MixRoute = {
  fullMix: boolean;
  band: Record<BandId, boolean>;
  /** Drum stem is in the mix. Off after a separation so the player is drumless. */
  drumsOn: boolean;
  /** Linear gain used while the drum stem is on. */
  drumsVolume: number;
  /** Last non-zero drum gain, restored the next time Bateria is checked. */
  drumsLevel: number;
};

export type BandChoice = { id: BandId; label: string };

const DEFAULT_DRUMS_LEVEL = 0.5;

export function initialMixRoute(): MixRoute {
  return {
    fullMix: false,
    band: { vocals: true, other: true, bass: true },
    drumsOn: false,
    drumsVolume: 0,
    drumsLevel: DEFAULT_DRUMS_LEVEL,
  };
}

export function withFullMix(route: MixRoute, on: boolean): MixRoute {
  return { ...route, fullMix: on };
}

export function withBand(route: MixRoute, id: BandId, on: boolean): MixRoute {
  return { ...route, band: { ...route.band, [id]: on } };
}

/** Checking Bateria restores the last non-zero level (50% the first time) so it is audible. */
export function withDrums(route: MixRoute, on: boolean): MixRoute {
  if (!on) return { ...route, drumsOn: false };
  const level = route.drumsLevel > 0 ? route.drumsLevel : DEFAULT_DRUMS_LEVEL;
  return { ...route, drumsOn: true, drumsVolume: level, drumsLevel: level };
}

export function withDrumsPercent(route: MixRoute, percent: number): MixRoute {
  const gain = Math.min(1, Math.max(0, percent / 100));
  return {
    ...route,
    drumsOn: true,
    drumsVolume: gain,
    drumsLevel: gain > 0 ? gain : route.drumsLevel,
  };
}

/** Per-stem linear gain. Mix completo bypasses every stem. */
export function stemGains(route: MixRoute): Record<StemId, number> {
  if (route.fullMix) return { vocals: 0, other: 0, bass: 0, drums: 0 };
  return {
    vocals: route.band.vocals ? 1 : 0,
    other: route.band.other ? 1 : 0,
    bass: route.band.bass ? 1 : 0,
    drums: route.drumsOn ? route.drumsVolume : 0,
  };
}

export function bandChoices(separated: boolean, stems: StemId[]): BandChoice[] {
  const has = (id: StemId) => stems.includes(id);
  if (separated && (has("vocals") || has("bass"))) {
    const items: BandChoice[] = [];
    if (has("vocals")) items.push({ id: "vocals", label: "Voz" });
    if (has("other")) items.push({ id: "other", label: "Guitarra / Outros" });
    if (has("bass")) items.push({ id: "bass", label: "Baixo" });
    return items;
  }
  if (separated && has("other")) return [{ id: "other", label: "Banda (sem bateria)" }];
  if (has("other")) return [{ id: "other", label: "Áudio do chart" }];
  return [];
}

export function bandMenuLabel(route: MixRoute, choices: BandChoice[]): string {
  const on = choices.filter((choice) => route.band[choice.id]).length;
  return `Faixas da banda (${on}/${choices.length})`;
}
