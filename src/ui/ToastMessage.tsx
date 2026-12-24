import { getThemeById, type ThemeId } from "../theme/themes";
import "./toastMessage.css";

export type ToastTone = "info" | "success" | "error";

const TONE_GLYPH: Record<ToastTone, string> = {
  info: "ℹ",
  success: "✓",
  error: "!",
};

/**
 * Non-blocking informative toast driven by central theme tokens.
 * Pointer events pass through the outer wrapper so gameplay and sheet touches are never blocked.
 */
export function ToastMessage({
  message,
  tone = "info",
  theme,
  onDismiss,
}: {
  message: string | null;
  tone?: ToastTone;
  theme: ThemeId;
  onDismiss?: () => void;
}) {
  if (!message) return null;
  const themeDef = getThemeById(theme);

  return (
    <div
      className="app-toast-wrap"
      role={tone === "error" ? "alert" : "status"}
      aria-live={tone === "error" ? "assertive" : "polite"}
      data-tone={tone}
      data-theme={themeDef.id}
      data-theme-category={themeDef.category}
      data-color-scheme={themeDef.colorScheme}
    >
      <div className="app-toast">
        <span className="app-toast-icon" aria-hidden="true">
          {TONE_GLYPH[tone]}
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
