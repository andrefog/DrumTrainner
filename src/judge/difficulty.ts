export type JudgeDifficultyId = "mamae" | "ninguem" | "baqueta" | "estepario";

export type JudgeDifficultyMeta = {
  id: JudgeDifficultyId;
  level: 1 | 2 | 3 | 4;
  name: string;
  shortName: string;
  description: string;
  badge: string;
};

export const JUDGE_DIFFICULTY_IDS: readonly JudgeDifficultyId[] = [
  "mamae",
  "ninguem",
  "baqueta",
  "estepario",
];

export const DEFAULT_JUDGE_DIFFICULTY: JudgeDifficultyId = "baqueta";

export const JUDGE_DIFFICULTIES: Record<JudgeDifficultyId, JudgeDifficultyMeta> = {
  mamae: {
    id: "mamae",
    level: 1,
    name: "Orgulho da Mamãe",
    shortName: "Orgulho da Mamãe",
    description: "Qualquer pad no tempo conta — acertou o ritmo, limpou o tempo!",
    badge: "💖",
  },
  ninguem: {
    id: "ninguem",
    level: 2,
    name: "Ninguém Tá Vendo",
    shortName: "Ninguém Tá Vendo",
    description: "Qualquer pad vale, mas precisa bater pelo menos a mesma quantidade de pads das notas.",
    badge: "👀",
  },
  baqueta: {
    id: "baqueta",
    level: 3,
    name: "Baqueta Quebrada",
    shortName: "Baqueta Quebrada",
    description: "Peças certas no tempo, sem punir batidas extras.",
    badge: "🥁",
  },
  estepario: {
    id: "estepario",
    level: 4,
    name: "El Estepario Siberiano",
    shortName: "El Estepario",
    description: "Tudo exato: peça errada, batida extra ou fora do lugar dá erro!",
    badge: "🔥",
  },
};

export function isJudgeDifficulty(value: unknown): value is JudgeDifficultyId {
  return value === "mamae" || value === "ninguem" || value === "baqueta" || value === "estepario";
}
