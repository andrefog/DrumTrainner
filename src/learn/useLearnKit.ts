import { useMemo } from "react";
import { createLearnKit, type LearnKit } from "./kit";
import type { ProgressStore } from "./progress";
import type { KeyValueStorage } from "./storage";

/** Stable kit. Pass the app-wide `progress` store so profiles stay one copy. */
export function useLearnKit(options: { storage?: KeyValueStorage; progress?: ProgressStore } = {}): LearnKit {
  const storage = options.storage;
  const progress = options.progress;
  return useMemo(() => createLearnKit(progress ? { progress } : { storage }), [storage, progress]);
}
