import { PRESETS } from "../score/presets";

export type DrillCategoryId = "grooves" | "fills" | "rudiments" | "feet";
export type DrillDifficulty = "Fácil" | "Médio" | "Difícil";

export type DrillMeta = {
  id: string;
  category: DrillCategoryId;
  badge: string;
  difficulty: DrillDifficulty;
};

export type DrillCard = DrillMeta & { title: string; bpm: number };

export const DRILL_CATEGORIES: { id: DrillCategoryId; title: string; subtitle: string }[] = [
  { id: "grooves", title: "Ritmos", subtitle: "Grooves" },
  { id: "fills", title: "Viradas", subtitle: "Passagens" },
  { id: "rudiments", title: "Mãozinhas", subtitle: "Rudimentos" },
  { id: "feet", title: "Pezinho", subtitle: "Pedal" },
];

/** New drills are another row here, plus a preset the trainer already knows how to play. */
export const DRILL_META: readonly DrillMeta[] = [
  { id: "groove_verso", category: "grooves", badge: "rock", difficulty: "Fácil" },
  { id: "hard_ride", category: "grooves", badge: "hard rock", difficulty: "Médio" },
  { id: "musica_completa", category: "grooves", badge: "música", difficulty: "Médio" },
  { id: "rock_virada", category: "fills", badge: "virada 1 compasso", difficulty: "Médio" },
  { id: "maozinha_simples", category: "rudiments", badge: "toques simples", difficulty: "Fácil" },
  { id: "pezinho_pulso", category: "feet", badge: "semínimas", difficulty: "Fácil" },
];

export function drillCards(): DrillCard[] {
  return DRILL_META.flatMap((meta) => {
    const score = PRESETS[meta.id];
    if (!score) return [];
    return [{ ...meta, title: score.title, bpm: score.bpm }];
  });
}

export function drillsIn(category: DrillCategoryId): DrillCard[] {
  return drillCards().filter((card) => card.category === category);
}
