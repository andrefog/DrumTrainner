import { JUDGMENT_DISPLAY } from "../judge/hitWindows";
import type { Judgment } from "../types/score";

export function judgmentText(kind: Judgment | null): [string, string] {
  if (kind === "perfect") return [JUDGMENT_DISPLAY.perfect.floater, "perfect"];
  if (kind === "good") return [JUDGMENT_DISPLAY.good.floater, "good"];
  if (kind === "poor") return [JUDGMENT_DISPLAY.poor.floater, "poor"];
  if (kind === "miss") return [JUDGMENT_DISPLAY.miss.floater, "miss"];
  return ["—", ""];
}

export function formatDeltaMs(ms: number): string {
  return `Δ ${ms > 0 ? "+" : ""}${ms} ms`;
}
