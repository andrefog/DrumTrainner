import { useCallback, useState } from "react";
import {
  canRedo,
  canUndo,
  pushHistory,
  redoHistory,
  replacePresent,
  seedHistory,
  undoHistory,
} from "./history";
import type { BarClip } from "./bars";
import { stepTicks, type EditorDoc, type SubdivisionId } from "./types";
import type { LaneId } from "../song/types";

export type CellRef = { lane: LaneId; tick: number };

export function useEditorSession(initial: EditorDoc) {
  const [history, setHistory] = useState(() => seedHistory(initial));
  const [snap, setSnap] = useState<SubdivisionId>("eighth");
  const [clip, setClip] = useState<BarClip | null>(null);
  const [bar, setBar] = useState(0);
  const [selection, setSelection] = useState<CellRef | null>(null);
  const doc = history.present;
  const activeBar = Math.min(bar, Math.max(0, doc.barCount - 1));

  const edit = useCallback((recipe: (doc: EditorDoc) => EditorDoc, coalesce = false) => {
    setHistory((current) => {
      const next = recipe(current.present);
      if (next === current.present) return current;
      if (coalesce && current.past.length > 0) return replacePresent(current, next);
      return pushHistory(current, next);
    });
  }, []);

  const undo = useCallback(() => setHistory((current) => undoHistory(current)), []);
  const redo = useCallback(() => setHistory((current) => redoHistory(current)), []);

  return {
    doc,
    step: stepTicks(doc.song.resolution, snap),
    snap,
    setSnap,
    clip,
    setClip,
    bar: activeBar,
    setBar,
    selection,
    setSelection,
    edit,
    undo,
    redo,
    undoable: canUndo(history),
    redoable: canRedo(history),
  };
}
