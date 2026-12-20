import { getThemeById, type ThemeCategory, type ThemeId } from "../../theme/themes";
import type { CastMember, CountCharacterChoice, CountCharacterId } from "./castMember";
import { ghostSpider } from "./ghostSpider";

export type { CastMember, CountCharacterChoice, CountCharacterId };

const hedgehog: CastMember = {
  id: "hedgehog",
  label: "Ouriço",
  aria: "Ouriço tocando baquetas",
  loadSheet: () => import("../../assets/hedgehog_sheet.webp").then((mod) => mod.default),
};

const metalhead: CastMember = {
  id: "metalhead",
  label: "Metaleiro",
  aria: "Metaleiro tocando baquetas",
  loadSheet: () => import("../../assets/metalhead_sheet.webp").then((mod) => mod.default),
};

const liz: CastMember = {
  id: "liz",
  label: "Liz",
  aria: "Liz tocando baquetas",
  loadSheet: () => import("../../assets/liz_sheet.webp").then((mod) => mod.default),
};

/**
 * Count-in cast. Add a character by appending one entry.
 * `ghostSpider` is Marvel IP — delete that one line (and its module) to drop her.
 */
export const CAST: readonly CastMember[] = [hedgehog, metalhead, ghostSpider, liz];

/** Infantil ignores the saved choice and draws one of these each visit. */
export function pickCountCharacter(random: () => number = Math.random): CountCharacterId {
  const index = Math.min(CAST.length - 1, Math.floor(random() * CAST.length));
  return CAST[index]?.id ?? "hedgehog";
}

/** Automático: hedgehog on kids themes, metalhead on studio themes. */
export const COUNT_CHARACTER_BY_CATEGORY: Record<ThemeCategory, CountCharacterId> = {
  kids: "hedgehog",
  studio: "metalhead",
};

export function castById(id: CountCharacterId): CastMember | undefined {
  return CAST.find((member) => member.id === id);
}

export function isCastId(value: unknown): value is CountCharacterId {
  return typeof value === "string" && CAST.some((member) => member.id === value);
}

export function isCountCharacterChoice(value: unknown): value is CountCharacterChoice {
  return value === "auto" || isCastId(value);
}

/** Kid profiles ask for the spider when she is still registered. */
export function defaultCountCharacter(kind: "kid" | "adult"): CountCharacterChoice {
  if (kind === "kid" && isCastId("ghostSpider")) return "ghostSpider";
  return "auto";
}

/** A missing or removed id falls back to Automático for the current theme category. */
export function resolveCountCharacter(choice: CountCharacterChoice, theme: ThemeId): CountCharacterId {
  if (choice !== "auto" && isCastId(choice)) return choice;
  const themed = COUNT_CHARACTER_BY_CATEGORY[getThemeById(theme).category];
  return isCastId(themed) ? themed : CAST[0]?.id ?? "hedgehog";
}
