import { useCallback, useEffect, useState } from "react";
import { readLocalCharts, writeLocalCharts } from "./idb";
import { addLocalChart, removeLocalChart, renameLocalChart, type LocalChart, type LocalChartDraft } from "./library";

export function useLocalCharts() {
  const [charts, setCharts] = useState<LocalChart[]>([]);
  useEffect(() => {
    let alive = true;
    void readLocalCharts()
      .then((rows) => {
        if (alive) setCharts(rows);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const save = useCallback(
    (draft: LocalChartDraft) => {
      const id = globalThis.crypto?.randomUUID?.() ?? `c-${Date.now().toString(36)}`;
      setCharts((current) => {
        const next = addLocalChart(current, draft, new Date().toISOString(), id);
        void writeLocalCharts(next).catch(() => {});
        return next;
      });
    },
    [],
  );

  const rename = useCallback((id: string, label: string) => {
    setCharts((current) => {
      const next = renameLocalChart(current, id, label);
      void writeLocalCharts(next).catch(() => {});
      return next;
    });
  }, []);

  const remove = useCallback((id: string) => {
    setCharts((current) => {
      const next = removeLocalChart(current, id);
      void writeLocalCharts(next).catch(() => {});
      return next;
    });
  }, []);

  return { charts, save, rename, remove };
}
