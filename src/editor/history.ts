/** Undo stack of immutable snapshots. The caller must not mutate a value after pushing it. */
export type History<T> = {
  past: T[];
  present: T;
  future: T[];
};

const LIMIT = 80;

export function seedHistory<T>(present: T): History<T> {
  return { past: [], present, future: [] };
}

export function pushHistory<T>(history: History<T>, next: T): History<T> {
  if (Object.is(next, history.present)) return history;
  const past = history.past.length >= LIMIT ? history.past.slice(history.past.length - LIMIT + 1) : history.past.slice();
  past.push(history.present);
  return { past, present: next, future: [] };
}

/** Replace the current snapshot without adding an undo step. Used while a slider is dragging. */
export function replacePresent<T>(history: History<T>, next: T): History<T> {
  if (Object.is(next, history.present)) return history;
  return { past: history.past, present: next, future: history.future };
}

export function undoHistory<T>(history: History<T>): History<T> {
  const previous = history.past[history.past.length - 1];
  if (previous === undefined) return history;
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
  };
}

export function redoHistory<T>(history: History<T>): History<T> {
  const next = history.future[0];
  if (next === undefined) return history;
  return {
    past: [...history.past, history.present],
    present: next,
    future: history.future.slice(1),
  };
}

export function canUndo<T>(history: History<T>): boolean {
  return history.past.length > 0;
}

export function canRedo<T>(history: History<T>): boolean {
  return history.future.length > 0;
}
