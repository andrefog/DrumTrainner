import { useEffect } from "react";

export type WakeLockSentinelLike = {
  readonly released?: boolean;
  release(): Promise<void>;
  addEventListener?: (type: "release", listener: () => void) => void;
  removeEventListener?: (type: "release", listener: () => void) => void;
};

export type WakeLockNavigatorLike = {
  wakeLock?: {
    request(type: "screen"): Promise<WakeLockSentinelLike>;
  };
};

export type WakeLockDocumentLike = {
  readonly visibilityState: DocumentVisibilityState;
  addEventListener(type: "visibilitychange", listener: () => void): void;
  removeEventListener(type: "visibilitychange", listener: () => void): void;
};

export function isWakeLockSupported(nav?: WakeLockNavigatorLike | null): boolean {
  const target = nav !== undefined ? nav : typeof navigator !== "undefined" ? (navigator as WakeLockNavigatorLike) : null;
  return Boolean(target && "wakeLock" in target && typeof target.wakeLock?.request === "function");
}

export type WakeLockController = {
  setActive(active: boolean): void;
  dispose(): void;
};

/**
 * Pure Screen Wake Lock lifecycle manager (decoupled from React for deterministic testing).
 * - Requests `navigator.wakeLock.request("screen")` when active.
 * - Re-acquires automatically on `visibilitychange` when returning to `"visible"` while active.
 * - Releases cleanly on deactivation, unmount, or if a pending request settles after deactivation.
 */
export function createWakeLockController(env?: {
  navigator?: WakeLockNavigatorLike | null;
  document?: WakeLockDocumentLike | null;
}): WakeLockController {
  const nav =
    env && "navigator" in env
      ? env.navigator
      : typeof navigator !== "undefined"
        ? (navigator as WakeLockNavigatorLike)
        : null;
  const doc =
    env && "document" in env
      ? env.document
      : typeof document !== "undefined"
        ? (document as WakeLockDocumentLike)
        : null;

  let active = false;
  let disposed = false;
  let pendingToken: number | null = null;
  let generation = 0;
  let sentinel: WakeLockSentinelLike | null = null;
  let listeningVisibility = false;

  const onSentinelRelease = () => {
    sentinel = null;
  };

  const detachSentinel = () => {
    if (!sentinel) return;
    const current = sentinel;
    sentinel = null;
    current.removeEventListener?.("release", onSentinelRelease);
    try {
      void Promise.resolve(current.release()).catch(() => {});
    } catch {
      /* Ignore release errors on browsers that already dropped the sentinel. */
    }
  };

  const requestLock = () => {
    if (disposed || !active) return;
    if (!isWakeLockSupported(nav) || !nav?.wakeLock) return;
    if (sentinel && !sentinel.released) return;
    if (pendingToken === generation) return;
    if (doc && doc.visibilityState === "hidden") return;

    const token = ++generation;
    pendingToken = token;
    try {
      void Promise.resolve(nav.wakeLock.request("screen"))
        .then((next) => {
          if (pendingToken === token) pendingToken = null;
          if (disposed || !active || token !== generation) {
            try {
              void Promise.resolve(next.release()).catch(() => {});
            } catch {
              /* ignore */
            }
            return;
          }
          sentinel = next;
          next.addEventListener?.("release", onSentinelRelease);
        })
        .catch(() => {
          if (pendingToken === token) pendingToken = null;
        });
    } catch {
      if (pendingToken === token) pendingToken = null;
    }
  };

  const onVisibilityChange = () => {
    if (!disposed && active && doc?.visibilityState === "visible") {
      requestLock();
    }
  };

  const bindVisibility = () => {
    if (listeningVisibility || !doc) return;
    doc.addEventListener("visibilitychange", onVisibilityChange);
    listeningVisibility = true;
  };

  const unbindVisibility = () => {
    if (!listeningVisibility || !doc) return;
    doc.removeEventListener("visibilitychange", onVisibilityChange);
    listeningVisibility = false;
  };

  return {
    setActive(nextActive: boolean) {
      if (disposed) return;
      if (nextActive === active) {
        if (active) requestLock();
        return;
      }
      active = nextActive;
      if (active) {
        if (isWakeLockSupported(nav)) {
          bindVisibility();
          requestLock();
        }
      } else {
        generation += 1;
        unbindVisibility();
        detachSentinel();
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      active = false;
      generation += 1;
      unbindVisibility();
      detachSentinel();
    },
  };
}

/**
 * Keeps the device screen awake via the Screen Wake Lock API while `active` is true.
 * Automatically re-acquires on tab visibility restoration and releases on deactivation or unmount.
 */
export function useWakeLock(active: boolean): { readonly isSupported: boolean } {
  const isSupported = isWakeLockSupported();

  useEffect(() => {
    if (!active || !isWakeLockSupported()) return;
    const controller = createWakeLockController();
    controller.setActive(true);
    return () => {
      controller.dispose();
    };
  }, [active]);

  return { isSupported };
}
