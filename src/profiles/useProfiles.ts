import { useCallback, useMemo, useState } from "react";
import { ProgressStore } from "../learn/progress";
import { learnLocalStorage } from "../learn/storage";
import type { ProfilePrefs } from "./prefs";

export function useProfiles() {
  const store = useMemo(() => new ProgressStore({ storage: learnLocalStorage }), []);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((value) => value + 1), []);
  void tick;
  const save = useCallback(
    (id: string, patch: Partial<ProfilePrefs>) => {
      store.patchPrefs(id, patch);
      refresh();
    },
    [refresh, store],
  );
  return { store, players: store.players(), active: store.active(), refresh, save };
}
