import type { RegionId } from "../region/region";
import { carnaval } from "./themes/carnaval";
import { halloween } from "./themes/halloween";
import { namorados } from "./themes/namorados";
import { natal } from "./themes/natal";

/**
 * Open registry. A new festivity is a module under `themes/` plus one line in this list.
 * Namorados is before Carnaval so 14 February wins when the carnival window covers it.
 */
export const SEASONAL_THEMES = [natal, halloween, namorados, carnaval] as const;

export type FestivityId = (typeof SEASONAL_THEMES)[number]["id"];
export type FestivityChoice = "auto" | "off" | FestivityId;

export function isFestivityChoice(value: unknown): value is FestivityChoice {
  return value === "auto" || value === "off" || (typeof value === "string" && SEASONAL_THEMES.some((theme) => theme.id === value));
}

export function seasonalById(id: string) {
  return SEASONAL_THEMES.find((theme) => theme.id === id);
}

/** Automático follows the calendar. A named choice stays on even outside its window. */
export function resolveFestivity(choice: FestivityChoice, date: Date, region: RegionId): FestivityId | null {
  if (choice === "off") return null;
  if (choice !== "auto") return seasonalById(choice)?.id ?? null;
  return SEASONAL_THEMES.find((theme) => theme.activeOn(date, region))?.id ?? null;
}
