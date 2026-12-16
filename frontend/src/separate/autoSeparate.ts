import { isDrumStemSet, type AudioRole } from "../import/audioFiles";

export type AutoSeparateReason = "training" | "not-full-mix" | "unsupported" | "cache" | "separate";

export type AutoSeparateDecision = {
  run: boolean;
  reason: AutoSeparateReason;
};

/** A package whose only audio is the full mix (`song.opus`, `song.ogg`, `song.mp3`). */
export function isLoneFullMix(roles: readonly AudioRole[]): boolean {
  return roles.length === 1 && roles[0] === "mix" && !isDrumStemSet(roles);
}

/**
 * Background Demucs. Trainings never start it. A cached stem set is applied
 * even when this device cannot run the model. Anything already split is left alone.
 */
export function decideAutoSeparate(input: {
  training: boolean;
  roles: readonly AudioRole[];
  supportOk: boolean;
  cached: boolean;
}): AutoSeparateDecision {
  if (input.training) return { run: false, reason: "training" };
  if (!isLoneFullMix(input.roles)) return { run: false, reason: "not-full-mix" };
  if (input.cached) return { run: true, reason: "cache" };
  if (!input.supportOk) return { run: false, reason: "unsupported" };
  return { run: true, reason: "separate" };
}
