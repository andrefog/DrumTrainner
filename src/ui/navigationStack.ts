import type { WaitPassage } from "../engine/waitPassage";
import type { AdultRoadmapTab } from "../learn/ui/roadmap/AdultRoadmapView";
import type { KidsRoadmapTab } from "../learn/ui/roadmap/KidsRoadmapView";
import type { EditorSession } from "../studio/session";
import type { LibraryFilter } from "../studio/types";
import type { ExerciseCategory, ExerciseLevel } from "../train/library";
import type { DrillItem, DrillStatusFilter } from "./drills/drillsModel";

export type DrillsNavContext = {
  category: ExerciseCategory;
  difficulty: ExerciseLevel | "all";
  meter: string | "all";
  status: DrillStatusFilter;
  query: string;
};

export type DrillsWaitSession = {
  drill: DrillItem;
  bpm?: number;
  queue: readonly DrillItem[] | null;
  index: number;
};

export type NavigationEntry =
  | { kind: "game" }
  | { kind: "game-wait"; passage: WaitPassage; selection: { start: number; end: number } | null }
  | { kind: "drills"; context: DrillsNavContext }
  | { kind: "drills-wait"; session: DrillsWaitSession }
  | { kind: "learn"; kidsTab: KidsRoadmapTab; adultTab: AdultRoadmapTab }
  | { kind: "learn-wait"; lessonId: string }
  | { kind: "studio-library"; filter: LibraryFilter }
  | { kind: "studio-editor"; session: EditorSession; sessionNonce: number };

export type NavigationStack = readonly [NavigationEntry, ...NavigationEntry[]];

export const DEFAULT_DRILLS_CONTEXT: DrillsNavContext = {
  category: "grooves",
  difficulty: "all",
  meter: "all",
  status: "all",
  query: "",
};

export function createInitialNavigationStack(): NavigationStack {
  return [{ kind: "game" }];
}

export function currentNavigationEntry(stack: NavigationStack): NavigationEntry {
  return stack[stack.length - 1] ?? { kind: "game" };
}

export function pushNavigation(stack: NavigationStack, entry: NavigationEntry): NavigationStack {
  return [...stack, entry];
}

export function popNavigation(stack: NavigationStack): NavigationStack {
  if (stack.length <= 1) return createInitialNavigationStack();
  const [first, ...rest] = stack.slice(0, -1);
  return first ? [first, ...rest] : createInitialNavigationStack();
}

export function updateTopNavigation(
  stack: NavigationStack,
  updater: (current: NavigationEntry) => NavigationEntry,
): NavigationStack {
  const top = currentNavigationEntry(stack);
  const next = updater(top);
  if (next === top) return stack;
  if (stack.length <= 1) return [next];
  const [first, ...middle] = stack.slice(0, -1);
  return first ? [first, ...middle, next] : [next];
}

export function resetNavigationToGame(): NavigationStack {
  return createInitialNavigationStack();
}

export function hasNavigationKind(stack: NavigationStack, kind: NavigationEntry["kind"]): boolean {
  return stack.some((entry) => entry.kind === kind);
}
