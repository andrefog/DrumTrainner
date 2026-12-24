import { useCallback, useEffect, useState } from "react";

export type FullscreenElementLike = {
  requestFullscreen?: () => Promise<void> | void;
  webkitRequestFullscreen?: () => Promise<void> | void;
};

export type FullscreenDocumentLike = {
  readonly fullscreenEnabled?: boolean;
  readonly webkitFullscreenEnabled?: boolean;
  readonly fullscreenElement?: Element | null;
  readonly webkitFullscreenElement?: Element | null;
  readonly documentElement?: FullscreenElementLike | null;
  exitFullscreen?: () => Promise<void> | void;
  webkitExitFullscreen?: () => Promise<void> | void;
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
};

function defaultDocument(): FullscreenDocumentLike | null {
  return typeof document !== "undefined" ? (document as unknown as FullscreenDocumentLike) : null;
}

export function isFullscreenSupported(doc?: FullscreenDocumentLike | null): boolean {
  const target = doc !== undefined ? doc : defaultDocument();
  if (!target) return false;
  return Boolean(target.fullscreenEnabled || target.webkitFullscreenEnabled);
}

export function isFullscreenActive(doc?: FullscreenDocumentLike | null): boolean {
  const target = doc !== undefined ? doc : defaultDocument();
  if (!target) return false;
  return Boolean(target.fullscreenElement || target.webkitFullscreenElement);
}

export type FullscreenController = {
  readonly isSupported: boolean;
  isFullscreen(): boolean;
  toggleFullscreen(): Promise<void>;
  subscribe(listener: (active: boolean) => void): () => void;
};

/**
 * Pure Fullscreen API controller with standard + WebKit vendor fallback.
 * Safe against rejected promises and synced with `fullscreenchange` / `webkitfullscreenchange`.
 */
export function createFullscreenController(doc?: FullscreenDocumentLike | null): FullscreenController {
  const target = doc !== undefined ? doc : defaultDocument();
  const supported = isFullscreenSupported(target);

  const toggleFullscreen = async (): Promise<void> => {
    if (!target || !supported) return;
    try {
      if (isFullscreenActive(target)) {
        if (typeof target.exitFullscreen === "function") {
          await target.exitFullscreen();
        } else if (typeof target.webkitExitFullscreen === "function") {
          await target.webkitExitFullscreen();
        }
        return;
      }
      const root = target.documentElement;
      if (typeof root?.requestFullscreen === "function") {
        await root.requestFullscreen();
      } else if (typeof root?.webkitRequestFullscreen === "function") {
        await root.webkitRequestFullscreen();
      }
    } catch {
      /* Safely ignore user-gesture / platform fullscreen rejections. */
    }
  };

  const subscribe = (listener: (active: boolean) => void): (() => void) => {
    if (!target) return () => {};
    const onChange = () => listener(isFullscreenActive(target));
    target.addEventListener("fullscreenchange", onChange);
    target.addEventListener("webkitfullscreenchange", onChange);
    return () => {
      target.removeEventListener("fullscreenchange", onChange);
      target.removeEventListener("webkitfullscreenchange", onChange);
    };
  };

  return {
    isSupported: supported,
    isFullscreen: () => isFullscreenActive(target),
    toggleFullscreen,
    subscribe,
  };
}

export type FullscreenState = {
  readonly isSupported: boolean;
  readonly isFullscreen: boolean;
  readonly toggleFullscreen: () => Promise<void>;
};

export function useFullscreen(): FullscreenState {
  const isSupported = isFullscreenSupported();
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => isFullscreenActive());

  useEffect(() => {
    const controller = createFullscreenController();
    return controller.subscribe(setIsFullscreen);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const controller = createFullscreenController();
    await controller.toggleFullscreen();
  }, []);

  return { isSupported, isFullscreen, toggleFullscreen };
}
