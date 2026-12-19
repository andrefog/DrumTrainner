import { useCallback, useEffect, useRef, useState } from "react";

const DEFAULT_TOAST_DURATION_MS = 4500;

export type ToastNoticeController = {
  message: string | null;
  show: (text: string, durationMs?: number) => void;
  dismiss: () => void;
};

/**
 * Lightweight auto-dismissing toast controller.
 * Cleans up its timer cleanly on replacement or unmount.
 */
export function useToastNotice(defaultDurationMs = DEFAULT_TOAST_DURATION_MS): ToastNoticeController {
  const [message, setMessage] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  const dismiss = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setMessage(null);
  }, []);

  const show = useCallback(
    (text: string, durationMs = defaultDurationMs) => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      setMessage(text);
      timerRef.current = window.setTimeout(() => {
        setMessage(null);
        timerRef.current = null;
      }, durationMs);
    },
    [defaultDurationMs],
  );

  useEffect(() => () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
  }, []);

  return { message, show, dismiss };
}
