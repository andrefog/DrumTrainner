import type { ProgressStore } from "./progress";

/**
 * Who is learning right now.
 * The learn screen reads the active learner through this seam so an app-wide
 * profile picker can replace it later and still use the same progress store.
 */
export interface ActiveProfileProvider {
  activeId(): string | null;
  activeName(): string | null;
}

/** Default provider: the active player already stored by Modo Aprender. */
export function progressProfile(store: ProgressStore): ActiveProfileProvider {
  return {
    activeId: () => store.active()?.id ?? null,
    activeName: () => store.active()?.name ?? null,
  };
}
