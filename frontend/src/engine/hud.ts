import type { Judgment } from "../types/score";

export function judgmentText(kind: Judgment | null): [string, string] {
  if (kind === "perfect") return ["PERFEITO", "perfect"];
  if (kind === "good") return ["BOM", "good"];
  if (kind === "miss") return ["ERRO", "miss"];
  return ["—", ""];
}

export function formatDeltaMs(ms: number): string {
  return `Δ ${ms > 0 ? "+" : ""}${ms} ms`;
}
