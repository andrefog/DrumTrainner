import { describe, expect, it, vi } from "vitest";
import {
  createWakeLockController,
  isWakeLockSupported,
  type WakeLockDocumentLike,
  type WakeLockNavigatorLike,
  type WakeLockSentinelLike,
} from "./useWakeLock";

function createMockWakeLockEnv() {
  let visibilityState: DocumentVisibilityState = "visible";
  const docListeners = new Map<string, Set<() => void>>();
  const doc: WakeLockDocumentLike & { setVisibility(state: DocumentVisibilityState): void } = {
    get visibilityState() {
      return visibilityState;
    },
    setVisibility(state: DocumentVisibilityState) {
      visibilityState = state;
      for (const listener of docListeners.get("visibilitychange") ?? []) {
        listener();
      }
    },
    addEventListener(type, listener) {
      const set = docListeners.get(type) ?? new Set();
      set.add(listener);
      docListeners.set(type, set);
    },
    removeEventListener(type, listener) {
      docListeners.get(type)?.delete(listener);
    },
  };

  const sentinels: Array<{ released: boolean; release: ReturnType<typeof vi.fn>; triggerRelease(): void }> = [];
  const request = vi.fn(async () => {
    const releaseListeners = new Set<() => void>();
    const entry = {
      released: false,
      release: vi.fn(async () => {
        entry.released = true;
      }),
      addEventListener(type: "release", listener: () => void) {
        if (type === "release") releaseListeners.add(listener);
      },
      removeEventListener(type: "release", listener: () => void) {
        if (type === "release") releaseListeners.delete(listener);
      },
      triggerRelease() {
        entry.released = true;
        for (const fn of releaseListeners) fn();
      },
    };
    sentinels.push(entry);
    return entry;
  });

  const nav: WakeLockNavigatorLike = {
    wakeLock: { request },
  };

  return { doc, nav, request, sentinels };
}

const flushMicrotasks = async () => {
  await Promise.resolve();
  await Promise.resolve();
};

describe("useWakeLock controller", () => {
  it("acquires wake lock when active, releases on deactivate, and reacquires on visibilitychange", async () => {
    const { doc, nav, request, sentinels } = createMockWakeLockEnv();
    expect(isWakeLockSupported(nav)).toBe(true);

    const controller = createWakeLockController({ navigator: nav, document: doc });
    controller.setActive(true);
    await flushMicrotasks();
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith("screen");
    expect(sentinels[0].released).toBe(false);

    // Tab hidden (browser releases sentinel) -> tab visible again -> reacquires automatically!
    sentinels[0].triggerRelease();
    doc.setVisibility("hidden");
    doc.setVisibility("visible");
    await flushMicrotasks();
    expect(request).toHaveBeenCalledTimes(2);
    expect(sentinels[1].released).toBe(false);

    // Deactivating releases the active sentinel
    controller.setActive(false);
    await flushMicrotasks();
    expect(sentinels[1].release).toHaveBeenCalledTimes(1);

    // Visibility changes while inactive do NOT reacquire
    doc.setVisibility("hidden");
    doc.setVisibility("visible");
    await flushMicrotasks();
    expect(request).toHaveBeenCalledTimes(2);

    controller.dispose();
  });

  it("releases a pending wake lock cleanly if disposed before request settles", async () => {
    const release = vi.fn(async () => {});
    let resolveReq!: (s: WakeLockSentinelLike) => void;
    const nav: WakeLockNavigatorLike = {
      wakeLock: {
        request: vi.fn(
          () =>
            new Promise<WakeLockSentinelLike>((resolve) => {
              resolveReq = resolve;
            }),
        ),
      },
    };
    const controller = createWakeLockController({ navigator: nav, document: null });
    controller.setActive(true);
    controller.dispose();
    resolveReq({ release });
    await flushMicrotasks();
    expect(release).toHaveBeenCalledTimes(1);
  });

  it("no-ops safely when navigator.wakeLock is unavailable or rejects", async () => {
    expect(isWakeLockSupported({})).toBe(false);
    const controller = createWakeLockController({ navigator: {}, document: null });
    expect(() => controller.setActive(true)).not.toThrow();
    controller.dispose();

    const failingNav: WakeLockNavigatorLike = {
      wakeLock: {
        request: vi.fn(async () => {
          throw new Error("NotAllowedError");
        }),
      },
    };
    const failing = createWakeLockController({ navigator: failingNav, document: null });
    expect(() => failing.setActive(true)).not.toThrow();
    await flushMicrotasks();
    failing.dispose();
  });
});
