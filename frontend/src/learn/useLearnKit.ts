import { useMemo } from "react";
import { createLearnKit, type LearnKit } from "./kit";
import type { KeyValueStorage } from "./storage";

/** Stable kit for a future screen. Pass the same storage instance across renders. */
export function useLearnKit(storage?: KeyValueStorage): LearnKit {
  return useMemo(() => createLearnKit({ storage }), [storage]);
}
