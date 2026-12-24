import { useCallback, useEffect, useRef, useState } from "react";
import type { ToastTone } from "./ToastMessage";

const DEFAULT_TOAST_DURATION_MS = 4500;

export type ToastNoticeController = {
  message: string | null;
  tone: ToastTone;
  show: (text: string, durationMs?: number, tone?: ToastTone) => void;
  dismiss: () => void;
};

/**
 * Lightweight auto-dismissing toast controller.
 * Cleans up its timer cleanly on replacement or unmount.
 */
export function useToastNotice(defaultDurationMs = DEFAULT_TOAST_DURATION_MS): ToastNoticeController {
  const [state, setState] = useState<{ message: string | null; tone: ToastTone }>({
    message: null,
    tone: "info",
  });
  const timerRef = useRef<number | null>(null);

  const dismiss = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setState((prev) => (prev.message === null ? prev : { ...prev, message: null }));
  }, []);

  const show = useCallback(
    (text: string, durationMs = defaultDurationMs, tone: ToastTone = "info") => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      setState({ message: text, tone });
      timerRef.current = window.setTimeout(() => {
        setState((prev) => ({ ...prev, message: null }));
        timerRef.current = null;
      }, durationMs);
    },
    [defaultDurationMs],
  );

  useEffect(() => () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
  }, []);

  return { message: state.message, tone: state.tone, show, dismiss };
}
