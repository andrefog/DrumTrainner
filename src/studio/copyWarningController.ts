export const COPY_WARNING_HOVER_DELAY_MS = 2000;
export const COPY_WARNING_TOUCH_DURATION_MS = 6000;

export type CopyWarningTrigger = "hover" | "tap" | "focus" | null;

export type CopyWarningState = {
  open: boolean;
  trigger: CopyWarningTrigger;
};

export type CopyWarningOptions = {
  hoverDelayMs?: number;
  touchDurationMs?: number;
  setTimer?: (callback: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimer?: (id: ReturnType<typeof setTimeout>) => void;
};

export type CopyWarningController = {
  getState: () => CopyWarningState;
  onPointerEnter: (pointerType?: string) => void;
  onPointerLeave: (pointerType?: string) => void;
  onTap: () => void;
  onKeyboardFocus: () => void;
  onBlur: () => void;
  onEscape: () => void;
  onOutsidePress: () => void;
  dispose: () => void;
};

/**
 * Pure timer-driven controller for the copy-warning `!` balloon:
 * - Desktop hover waits ~2s before showing and hides immediately when pointer leaves.
 * - Touch/tablet tap shows immediately and auto-hides after a readable delay.
 * - Keyboard focus opens accessibly and closes on blur or Escape.
 */
export function createCopyWarningController(
  onChange: (state: CopyWarningState) => void,
  options: CopyWarningOptions = {},
): CopyWarningController {
  const hoverDelayMs = options.hoverDelayMs ?? COPY_WARNING_HOVER_DELAY_MS;
  const touchDurationMs = options.touchDurationMs ?? COPY_WARNING_TOUCH_DURATION_MS;
  const setTimer = options.setTimer ?? ((cb, ms) => setTimeout(cb, ms));
  const clearTimer = options.clearTimer ?? ((id) => clearTimeout(id));

  let state: CopyWarningState = { open: false, trigger: null };
  let hoverTimer: ReturnType<typeof setTimeout> | null = null;
  let hideTimer: ReturnType<typeof setTimeout> | null = null;

  function clearAllTimers() {
    if (hoverTimer !== null) {
      clearTimer(hoverTimer);
      hoverTimer = null;
    }
    if (hideTimer !== null) {
      clearTimer(hideTimer);
      hideTimer = null;
    }
  }

  function update(next: CopyWarningState) {
    if (state.open === next.open && state.trigger === next.trigger) return;
    state = next;
    onChange(state);
  }

  function close() {
    clearAllTimers();
    update({ open: false, trigger: null });
  }

  return {
    getState: () => state,

    onPointerEnter(pointerType = "mouse") {
      if (pointerType === "touch") return;
      if (state.open && state.trigger === "hover") return;
      if (hoverTimer !== null) clearTimer(hoverTimer);
      hoverTimer = setTimer(() => {
        hoverTimer = null;
        if (hideTimer !== null) {
          clearTimer(hideTimer);
          hideTimer = null;
        }
        update({ open: true, trigger: "hover" });
      }, hoverDelayMs);
    },

    onPointerLeave(pointerType = "mouse") {
      if (pointerType === "touch") return;
      if (hoverTimer !== null) {
        clearTimer(hoverTimer);
        hoverTimer = null;
      }
      if (state.open && state.trigger === "hover") {
        update({ open: false, trigger: null });
      }
    },

    onTap() {
      if (hoverTimer !== null) {
        clearTimer(hoverTimer);
        hoverTimer = null;
      }
      if (state.open && state.trigger === "tap") {
        close();
        return;
      }
      if (hideTimer !== null) {
        clearTimer(hideTimer);
        hideTimer = null;
      }
      update({ open: true, trigger: "tap" });
      hideTimer = setTimer(() => {
        hideTimer = null;
        update({ open: false, trigger: null });
      }, touchDurationMs);
    },

    onKeyboardFocus() {
      clearAllTimers();
      update({ open: true, trigger: "focus" });
    },

    onBlur() {
      if (state.open || hoverTimer !== null || hideTimer !== null) {
        close();
      }
    },

    onEscape() {
      close();
    },

    onOutsidePress() {
      if (state.open) close();
    },

    dispose() {
      clearAllTimers();
    },
  };
}
