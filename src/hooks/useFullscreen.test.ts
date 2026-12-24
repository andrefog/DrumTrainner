import { describe, expect, it, vi } from "vitest";
import { createFullscreenController, isFullscreenSupported, type FullscreenDocumentLike } from "./useFullscreen";

function createMockFullscreenDoc(supported = true) {
  let activeElement: Element | null = null;
  const listeners = new Map<string, Set<() => void>>();

  const emit = (type: string) => {
    for (const fn of listeners.get(type) ?? []) fn();
  };

  const requestFullscreen = vi.fn(async () => {
    activeElement = {} as Element;
    emit("fullscreenchange");
  });

  const exitFullscreen = vi.fn(async () => {
    activeElement = null;
    emit("fullscreenchange");
  });

  const doc: FullscreenDocumentLike & { setExternalFullscreen(on: boolean): void } = {
    get fullscreenEnabled() {
      return supported;
    },
    get fullscreenElement() {
      return activeElement;
    },
    documentElement: { requestFullscreen },
    exitFullscreen,
    addEventListener(type, listener) {
      const set = listeners.get(type) ?? new Set();
      set.add(listener);
      listeners.set(type, set);
    },
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener);
    },
    setExternalFullscreen(on: boolean) {
      activeElement = on ? ({} as Element) : null;
      emit("fullscreenchange");
    },
  };

  return { doc, requestFullscreen, exitFullscreen };
}

describe("useFullscreen controller", () => {
  it("toggles enter/exit fullscreen and syncs on fullscreenchange", async () => {
    const { doc, requestFullscreen, exitFullscreen } = createMockFullscreenDoc(true);
    expect(isFullscreenSupported(doc)).toBe(true);

    const states: boolean[] = [];
    const controller = createFullscreenController(doc);
    const unsub = controller.subscribe((next) => states.push(next));

    expect(controller.isFullscreen()).toBe(false);
    await controller.toggleFullscreen();
    expect(requestFullscreen).toHaveBeenCalledTimes(1);
    expect(controller.isFullscreen()).toBe(true);

    await controller.toggleFullscreen();
    expect(exitFullscreen).toHaveBeenCalledTimes(1);
    expect(controller.isFullscreen()).toBe(false);

    // Syncs with external Escape key exit / browser gesture
    doc.setExternalFullscreen(true);
    doc.setExternalFullscreen(false);
    expect(states).toEqual([true, false, true, false]);
    unsub();
  });

  it("reports unsupported when Fullscreen API is unavailable and never throws", async () => {
    const { doc, requestFullscreen } = createMockFullscreenDoc(false);
    expect(isFullscreenSupported(doc)).toBe(false);

    const controller = createFullscreenController(doc);
    expect(controller.isSupported).toBe(false);
    await expect(controller.toggleFullscreen()).resolves.toBeUndefined();
    expect(requestFullscreen).not.toHaveBeenCalled();
  });
});
