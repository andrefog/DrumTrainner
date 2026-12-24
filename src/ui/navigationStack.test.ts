import { describe, expect, it } from "vitest";
import type { WaitPassage } from "../engine/waitPassage";
import { createBlankSession } from "../studio/session";
import { EXERCISES } from "../train/library";
import { buildDrillCatalog } from "./drills/drillsModel";
import {
  DEFAULT_DRILLS_CONTEXT,
  createInitialNavigationStack,
  currentNavigationEntry,
  popNavigation,
  pushNavigation,
  resetNavigationToGame,
  updateTopNavigation,
} from "./navigationStack";

const SAMPLE_PASSAGE: WaitPassage = {
  title: "Groove de Verso",
  bpm: 100,
  beatsPerBar: 4,
  beatUnit: 4,
  barCount: 2,
  sourceStartBar: 1,
  sourceEndBar: 2,
  notes: [{ absBeat: 0, bar: 0, beatInBar: 0, piece: "kick", vel: 110 }],
};

describe("navigationStack", () => {
  it("returns from Studio Editor -> Wait Mode (same passage) -> Main Screen without detouring to My Songs", () => {
    let stack = createInitialNavigationStack();
    expect(currentNavigationEntry(stack).kind).toBe("game");

    // Main Screen -> select bars 1..2 -> Wait Mode
    stack = pushNavigation(stack, {
      kind: "game-wait",
      passage: SAMPLE_PASSAGE,
      selection: { start: 1, end: 2 },
    });
    expect(currentNavigationEntry(stack).kind).toBe("game-wait");

    // Wait Mode -> Edit in Studio
    const session = createBlankSession();
    stack = pushNavigation(stack, { kind: "studio-editor", session, sessionNonce: 1 });
    expect(currentNavigationEntry(stack).kind).toBe("studio-editor");

    // Back from Studio -> returns directly to Wait Mode with exact same passage (never My Songs)
    stack = popNavigation(stack);
    const back1 = currentNavigationEntry(stack);
    expect(back1.kind).toBe("game-wait");
    if (back1.kind === "game-wait") {
      expect(back1.passage).toBe(SAMPLE_PASSAGE);
      expect(back1.selection).toEqual({ start: 1, end: 2 });
    }

    // Back again -> returns to Main Screen
    stack = popNavigation(stack);
    expect(currentNavigationEntry(stack).kind).toBe("game");
  });

  it("preserves Drills active tab across Drill -> Wait Mode -> Studio Editor -> Back -> Back", () => {
    const catalog = buildDrillCatalog(EXERCISES);
    const songDrill = catalog.find((item) => item.category === "songs") ?? catalog[0]!;
    let stack = createInitialNavigationStack();

    // Open Drills menu and switch to "songs" (Pegadas) tab
    stack = pushNavigation(stack, { kind: "drills", context: { ...DEFAULT_DRILLS_CONTEXT } });
    stack = updateTopNavigation(stack, (entry) =>
      entry.kind === "drills" ? { ...entry, context: { ...entry.context, category: "songs" } } : entry,
    );

    // Open drill in Wait Mode
    stack = pushNavigation(stack, {
      kind: "drills-wait",
      session: { drill: songDrill, queue: null, index: 0 },
    });

    // Open Studio Editor from Wait Mode
    stack = pushNavigation(stack, {
      kind: "studio-editor",
      session: createBlankSession(),
      sessionNonce: 2,
    });

    // First Back -> returns to drill in Wait Mode
    stack = popNavigation(stack);
    const waitTop = currentNavigationEntry(stack);
    expect(waitTop.kind).toBe("drills-wait");
    if (waitTop.kind === "drills-wait") {
      expect(waitTop.session.drill.id).toBe(songDrill.id);
    }

    // Second Back -> returns to Drills menu on the EXACT SAME "songs" tab
    stack = popNavigation(stack);
    const drillsTop = currentNavigationEntry(stack);
    expect(drillsTop.kind).toBe("drills");
    if (drillsTop.kind === "drills") {
      expect(drillsTop.context.category).toBe("songs");
    }

    // Third Back -> returns to Main Screen
    stack = popNavigation(stack);
    expect(currentNavigationEntry(stack).kind).toBe("game");
  });

  it("returns to My Songs Library only when the user actually came from My Songs Library", () => {
    let stack = createInitialNavigationStack();
    stack = pushNavigation(stack, { kind: "studio-library", filter: "mine" });
    stack = pushNavigation(stack, {
      kind: "studio-editor",
      session: createBlankSession(),
      sessionNonce: 3,
    });

    stack = popNavigation(stack);
    const top = currentNavigationEntry(stack);
    expect(top.kind).toBe("studio-library");
    if (top.kind === "studio-library") {
      expect(top.filter).toBe("mine");
    }

    // Never pops past game
    stack = popNavigation(popNavigation(stack));
    expect(currentNavigationEntry(stack).kind).toBe("game");
    expect(resetNavigationToGame()).toEqual([{ kind: "game" }]);
  });
});
