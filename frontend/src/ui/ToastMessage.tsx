import type { ThemeId } from "../theme/themes";
import "./toastMessage.css";

/**
 * Non-blocking informative toast compatible with all 3 app themes (Infantil, Escuro, Claro).
 * Pointer events pass through the outer wrapper so gameplay and sheet touches are never blocked.
 */
export function ToastMessage({
  message,
  theme,
  onDismiss,
}: {
  message: string | null;
  theme: ThemeId;
  onDismiss?: () => void;
}) {
  if (!message) return null;

  return (
    <div className="app-toast-wrap" role="status" aria-live="polite" data-theme={theme}>
      <div className="app-toast">
        <span className="app-toast-icon" aria-hidden="true">
          ℹ
        </span>
        <span className="app-toast-text">{message}</span>
        {onDismiss ? (
          <button
            type="button"
            className="app-toast-close"
            aria-label="Fechar aviso"
            onClick={onDismiss}
          >
            ✕
          </button>
        ) : null}
      </div>
    </div>
  );
}
