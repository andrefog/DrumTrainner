import { exerciseById } from "../train/library";
import { PRESETS } from "./presets";
import type { Score } from "../types/score";

/** A built-in loop or a library exercise, in the player score format. */
export function scoreById(id: string): Score | undefined {
  return PRESETS[id] ?? exerciseById(id)?.score;
}
