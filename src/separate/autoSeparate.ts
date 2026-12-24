import { isDrumStemSet, type AudioRole } from "../import/audioFiles";

export type AutoSeparateReason = "training" | "not-full-mix" | "on-demand" | "unsupported" | "cache";

export type AutoSeparateDecision = {
  run: boolean;
  reason: AutoSeparateReason;
};

/** A package whose only audio is the full mix (`song.opus`, `song.ogg`, `song.mp3`). */
export function isLoneFullMix(roles: readonly AudioRole[]): boolean {
  return roles.length === 1 && roles[0] === "mix" && !isDrumStemSet(roles);
}

/**
 * Song-open separation policy:
 * - Trainings never run separation.
 * - Already-split packages are left alone.
 * - Previously separated stems cached in IndexedDB are restored automatically (even on devices without Demucs support).
 * - Uncached full-mix songs NEVER trigger Demucs automatically; separation runs only on demand from the Mix panel.
 */
export function decideAutoSeparate(input: {
  training: boolean;
  roles: readonly AudioRole[];
  supportOk: boolean;
  cached: boolean;
  /** Partial checkpoints NEVER trigger automatic separation on song open; user must tap "Continuar separação". */
  hasCheckpoint?: boolean;
}): AutoSeparateDecision {
  if (input.training) return { run: false, reason: "training" };
  if (!isLoneFullMix(input.roles)) return { run: false, reason: "not-full-mix" };
  if (input.cached) return { run: true, reason: "cache" };
  if (!input.supportOk) return { run: false, reason: "unsupported" };
  return { run: false, reason: "on-demand" };
}
