import type { ProgressStore } from "./progress";

/**
 * Who is learning right now.
 * The shell passes this over the same ProgressStore the profile picker uses.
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
