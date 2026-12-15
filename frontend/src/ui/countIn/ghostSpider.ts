import type { CastMember } from "./castMember";

/**
 * Aranha-Fantasma is Marvel's Ghost-Spider.
 * This public app keeps her in this module plus `ghost_spider_sheet.webp`.
 * Delete both, and the single `ghostSpider` entry in `cast.ts`, to remove or swap her.
 */
export const ghostSpider: CastMember = {
  id: "ghostSpider",
  label: "Aranha-Fantasma",
  aria: "Aranha Fantasma tocando baquetas",
  loadSheet: () => import("../../assets/ghost_spider_sheet.webp").then((mod) => mod.default),
};
