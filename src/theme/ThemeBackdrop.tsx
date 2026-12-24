import type { ThemeDefinition } from "./types";
import "./themeBackdrop.css";

const EQ_HEIGHTS = [24, 38, 30, 50, 42, 54, 34, 46, 52, 40, 28, 48, 40, 32, 26, 36, 44, 30] as const;

export type ThemeBackdropVariant = "gameplay" | "celebration";

/**
 * Single reusable background decoration layer driven strictly by `theme.decorations.backdropPattern`
 * (`clouds-buntings`, `sparkles-hearts`, `studio-grid`, `none`) and `theme.decorations.particleColors`.
 *
 * - `variant="gameplay"` (default): clean atmospheric backdrop with ZERO buntings, clouds, or festive emojis
 *   (only subtle studio grid when configured).
 * - `variant="celebration"` (exclusively for the "Hora de descansar" modal): renders buntings, clouds,
 *   sparkles/hearts, and optional equalizer.
 */
export function ThemeBackdrop({
  theme,
  variant = "gameplay",
  quiet = false,
  showEqualizer = false,
  fixed = false,
}: {
  theme: ThemeDefinition;
  /** `"gameplay"` suppresses buntings/clouds; `"celebration"` enables full festive scenery (Rest screen only). */
  variant?: ThemeBackdropVariant;
  /** Softens motion when active gameplay is running. */
  quiet?: boolean;
  /** Optional subtle equalizer strip for dark studio summary screens. */
  showEqualizer?: boolean;
  /** Pin to viewport background (used by app Shell). */
  fixed?: boolean;
}) {
  const pattern = theme.decorations.backdropPattern;
  if (pattern === "none") return null;
  const fixedClass = fixed ? " is-fixed" : "";

  if (variant === "gameplay") {
    if (pattern !== "studio-grid") return null;
    return (
      <div
        className={`dt-backdrop is-studio-grid is-${theme.colorScheme}${quiet ? " is-quiet" : ""}${fixedClass}`}
        data-backdrop-pattern={pattern}
        data-backdrop-variant="gameplay"
        aria-hidden="true"
      >
        <div className="dt-backdrop-grid" />
      </div>
    );
  }

  const colors = theme.decorations.particleColors;
  const c0 = colors[0] ?? "#fb7185";
  const c1 = colors[1] ?? "#facc15";
  const c2 = colors[2] ?? "#34d399";
  const c3 = colors[3] ?? "#a855f7";
  const c4 = colors[4] ?? "#38bdf8";

  if (pattern === "studio-grid") {
    return (
      <div
        className={`dt-backdrop is-studio-grid is-${theme.colorScheme}${quiet ? " is-quiet" : ""}${fixedClass}`}
        data-backdrop-pattern={pattern}
        data-backdrop-variant="celebration"
        aria-hidden="true"
      >
        <div className="dt-backdrop-grid" />
        {showEqualizer && theme.colorScheme === "dark" ? (
          <div className="dt-backdrop-eq">
            {EQ_HEIGHTS.map((height, idx) => (
              <div
                key={idx}
                className="dt-backdrop-eq-bar"
                style={
                  {
                    height: `${height}px`,
                    "--dur": `${(2.0 + (idx % 5) * 0.35).toFixed(2)}s`,
                    "--del": `${(idx * 0.12).toFixed(2)}s`,
                  } as React.CSSProperties
                }
              />
            ))}
          </div>
        ) : null}
      </div>
    );
  }

  if (pattern === "sparkles-hearts") {
    return (
      <div
        className={`dt-backdrop is-sparkles-hearts${quiet ? " is-quiet" : ""}${fixedClass}`}
        data-backdrop-pattern={pattern}
        data-backdrop-variant="celebration"
        aria-hidden="true"
      >
        {/* Festive pastel bunting corners using theme's particle palette */}
        <svg className="dt-flags-left" data-buntings="1" viewBox="0 0 260 95" fill="none">
          <path d="M-8 38 Q120 65 255 -4" stroke="#ffffff" strokeWidth="2.5" opacity="0.9" />
          <polygon points="10,41 44,47 22,76" fill={c0} />
          <polygon points="52,48 86,51 67,82" fill={c1} />
          <polygon points="94,50 128,48 113,80" fill={c2} />
          <polygon points="136,46 168,39 158,72" fill={c3} />
          <polygon points="176,36 208,24 202,58" fill={c4} />
        </svg>
        <svg className="dt-flags-right" viewBox="0 0 260 95" fill="none">
          <path d="M268 38 Q140 65 5 -4" stroke="#ffffff" strokeWidth="2.5" opacity="0.9" />
          <polygon points="250,41 216,47 238,76" fill={c2} />
          <polygon points="208,48 174,51 193,82" fill={c0} />
          <polygon points="166,50 132,48 147,80" fill={c1} />
          <polygon points="124,46 92,39 102,72" fill={c3} />
          <polygon points="84,36 52,24 58,58" fill={c4} />
        </svg>

        {/* Soft pastel glowing clouds & hearts */}
        <svg className="dt-cloud is-bl" viewBox="0 0 200 90" fill="#ffffff">
          <circle cx="55" cy="56" r="26" />
          <circle cx="95" cy="40" r="34" />
          <circle cx="140" cy="54" r="26" />
          <rect x="48" y="54" width="98" height="28" rx="14" />
        </svg>
        <svg className="dt-cloud is-br" viewBox="0 0 200 90" fill="#ffffff">
          <circle cx="60" cy="56" r="24" />
          <circle cx="102" cy="42" r="32" />
          <circle cx="142" cy="56" r="24" />
          <rect x="52" y="54" width="94" height="26" rx="13" />
        </svg>

        <span className="dt-ambient-mark is-1" style={{ color: c0 }}>
          💖
        </span>
        <span className="dt-ambient-mark is-2" style={{ color: c1 }}>
          ✨
        </span>
        <span className="dt-ambient-mark is-3" style={{ color: c2 }}>
          🎶
        </span>
        <span className="dt-ambient-mark is-4" style={{ color: c3 }}>
          ⭐
        </span>
        <span className="dt-ambient-mark is-5" style={{ color: c0 }}>
          🩷
        </span>
      </div>
    );
  }

  // Default kids pattern: "clouds-buntings"
  return (
    <div
      className={`dt-backdrop is-clouds-buntings${quiet ? " is-quiet" : ""}${fixedClass}`}
      data-backdrop-pattern={pattern}
      data-backdrop-variant="celebration"
      aria-hidden="true"
    >
      <svg className="dt-flags-left" data-buntings="1" viewBox="0 0 260 95" fill="none">
        <path d="M-8 38 Q120 65 255 -4" stroke="#ffffff" strokeWidth="2.5" opacity="0.85" />
        <polygon points="10,41 44,47 22,76" fill={c1} />
        <polygon points="52,48 86,51 67,82" fill={c0} />
        <polygon points="94,50 128,48 113,80" fill={c4} />
        <polygon points="136,46 168,39 158,72" fill={c3} />
        <polygon points="176,36 208,24 202,58" fill={c2} />
      </svg>
      <svg className="dt-flags-right" viewBox="0 0 260 95" fill="none">
        <path d="M268 38 Q140 65 5 -4" stroke="#ffffff" strokeWidth="2.5" opacity="0.85" />
        <polygon points="250,41 216,47 238,76" fill={c3} />
        <polygon points="208,48 174,51 193,82" fill={c1} />
        <polygon points="166,50 132,48 147,80" fill={c0} />
        <polygon points="124,46 92,39 102,72" fill={c4} />
        <polygon points="84,36 52,24 58,58" fill={c2} />
      </svg>

      <svg className="dt-cloud is-tr" viewBox="0 0 160 80" fill="#ffffff">
        <circle cx="52" cy="48" r="22" />
        <circle cx="80" cy="36" r="28" />
        <circle cx="110" cy="48" r="20" />
        <rect x="46" y="48" width="68" height="22" rx="11" />
      </svg>
      <svg className="dt-cloud is-bl" viewBox="0 0 200 90" fill="#ffffff">
        <circle cx="55" cy="56" r="26" />
        <circle cx="95" cy="40" r="34" />
        <circle cx="140" cy="54" r="26" />
        <rect x="48" y="54" width="98" height="28" rx="14" />
      </svg>
      <svg className="dt-cloud is-br" viewBox="0 0 200 90" fill="#ffffff">
        <circle cx="60" cy="56" r="24" />
        <circle cx="102" cy="42" r="32" />
        <circle cx="142" cy="56" r="24" />
        <rect x="52" y="54" width="94" height="26" rx="13" />
      </svg>

      <span className="dt-ambient-mark is-1">🎵</span>
      <span className="dt-ambient-mark is-2">⭐</span>
      <span className="dt-ambient-mark is-3">🎶</span>
      <span className="dt-ambient-mark is-4">✨</span>
    </div>
  );
}
