import { memo } from "react";
import { formatHandLabel, HAND_VISUAL_COLORS, isFootPiece, resolveDisplayHand, type StickingOrigin } from "../../notation/sticking";
import { isCymbalPiece } from "../../pieces/art";
import { PIECES } from "../../pieces/mapping";
import type { NoteStyle } from "../../prefs/uiPrefs";
import type { ExperienceMode, ThemeId } from "../../theme/themes";
import type { Hand, PieceId } from "../../types/score";
import { DrumPieceIcon } from "../DrumPieceIcon";

export type WaitNoteVisualState = "pending" | "waiting" | "hit" | "miss" | "dimmed";

type Props = {
  piece: PieceId;
  color: string;
  style: NoteStyle;
  state: WaitNoteVisualState;
  hand?: Hand;
  stickingOrigin?: StickingOrigin;
  useUniversalStickingNotation?: boolean;
  leftHanded?: boolean;
  experienceMode?: ExperienceMode;
  theme?: ThemeId;
};

/**
 * Renders one drum note matching the real 2D Melodics visual language:
 * - Instrumentos: glowing rounded pad + DrumPieceIcon
 * - Notação: glowing rounded pad + crisp white percussion symbol
 * - Formas: iconic kick bar / cymbal diamond / drum circle with soft halo
 */
export const WaitNoteGlyph = memo(function WaitNoteGlyph({
  piece,
  color,
  style,
  state,
  hand,
  stickingOrigin,
  useUniversalStickingNotation = true,
  leftHanded = false,
  experienceMode = "adult",
}: Props) {
  const isKidsMode = experienceMode === "kids";
  const kind = PIECES[piece].kind;
  const openHat = piece === "hihat_open";
  const pedalHat = piece === "hihat_pedal";
  const showHand = hand != null && !isFootPiece(piece);
  const displayHand = showHand ? resolveDisplayHand(hand, leftHanded) : null;
  const handLabel = showHand
    ? formatHandLabel(hand, { useUniversalNotation: useUniversalStickingNotation, leftHanded })
    : null;
  const handColors = displayHand ? HAND_VISUAL_COLORS[displayHand] : null;

  return (
    <span
      className={`wm-note is-${state} is-style-${style}${openHat ? " is-open-hat" : ""}${pedalHat ? " is-pedal-hat" : ""}`}
      style={{ "--piece-color": color } as React.CSSProperties}
      data-piece={piece}
      data-state={state}
    >
      {style === "instruments" ? (
        <span className="wm-glow-pad">
          <span className="wm-glow-pad-shine" aria-hidden="true" />
          <DrumPieceIcon piece={piece === "hihat_pedal" ? "hihat_closed" : piece} color={color} size={34} decorative />
          {openHat ? <span className="wm-hat-ring is-open" aria-hidden="true" /> : null}
          {pedalHat ? (
            <>
              <span className="wm-hat-ring is-pedal" aria-hidden="true" />
              <span className="wm-pedal-plate" aria-hidden="true" />
            </>
          ) : null}
        </span>
      ) : style === "notation" ? (
        <span className="wm-glow-pad is-notation">
          <span className="wm-glow-pad-shine" aria-hidden="true" />
          <svg viewBox="0 0 36 36" width="24" height="24" aria-hidden="true">
            {isCymbalPiece(piece) ? (
              <>
                <path
                  d="M9 9 L27 27 M27 9 L9 27"
                  stroke="#fffaf3"
                  strokeWidth="3.8"
                  strokeLinecap="round"
                  fill="none"
                />
                {openHat ? (
                  <circle cx="18" cy="18" r="14" fill="none" stroke="#fff7a0" strokeWidth="2.2" />
                ) : null}
                {pedalHat ? (
                  <circle cx="18" cy="18" r="14" fill="none" stroke="#7dd3fc" strokeWidth="2" strokeDasharray="4 3" />
                ) : null}
              </>
            ) : (
              <ellipse
                cx="18"
                cy="18"
                rx="11"
                ry="8"
                transform="rotate(-14 18 18)"
                fill="#fffaf3"
              />
            )}
          </svg>
          {openHat ? <span className="wm-hat-ring is-open" aria-hidden="true" /> : null}
          {pedalHat ? (
            <>
              <span className="wm-hat-ring is-pedal" aria-hidden="true" />
              <span className="wm-pedal-plate" aria-hidden="true" />
            </>
          ) : null}
        </span>
      ) : (
        <span className="wm-shape-wrap">
          <svg viewBox="0 0 54 38" width="48" height="34" aria-hidden="true">
            {kind === "kick" ? (
              <>
                <rect x="4" y="10" width="46" height="18" rx="7" fill={color} stroke="rgba(15,23,42,0.45)" strokeWidth="2" />
                <rect x="11" y="13" width="32" height="4.5" rx="2.5" fill="rgba(255,255,255,0.36)" />
              </>
            ) : kind.includes("cymbal") ? (
              <>
                <polygon points="27,4 44,19 27,31 10,19" fill={color} stroke="rgba(15,23,42,0.45)" strokeWidth="2" strokeLinejoin="round" />
                <polygon points="27,8 37,17 27,19 17,17" fill="rgba(255,255,255,0.28)" />
                {kind === "cymbal_open" ? (
                  <circle cx="27" cy="18" r="15.5" fill="none" stroke="#fff7a0" strokeWidth="2.4" />
                ) : null}
                {kind === "cymbal_pedal" ? (
                  <>
                    <circle cx="27" cy="18" r="15.5" fill="none" stroke="#7dd3fc" strokeWidth="2.2" strokeDasharray="4 3" />
                    <rect x="19" y="32" width="16" height="4" rx="2" fill="#1e293b" />
                  </>
                ) : null}
              </>
            ) : (
              <>
                <circle cx="27" cy="19" r="14" fill={color} stroke="rgba(15,23,42,0.45)" strokeWidth="2" />
                <ellipse cx="27" cy="12.5" rx="8.5" ry="3.5" fill="rgba(255,255,255,0.34)" />
              </>
            )}
          </svg>
        </span>
      )}
      {showHand && handLabel && handColors ? (
        <span
          className={`wm-hand-badge is-${hand === "R" ? "right" : "left"}${stickingOrigin === "auto" ? " is-auto" : ""}${isKidsMode ? " is-kids" : ""}`}
          style={
            {
              "--hand-bg": handColors.bg,
              "--hand-border": handColors.border,
            } as React.CSSProperties
          }
          aria-label={`Mão ${hand === "R" ? "direita" : "esquerda"}`}
        >
          {handLabel}
        </span>
      ) : null}
      {state === "hit" ? (
        <span className="wm-hit-check" aria-hidden="true">
          ✓
        </span>
      ) : null}
      {state === "miss" ? (
        <span className="wm-miss-mark" aria-hidden="true">
          ✕
        </span>
      ) : null}
    </span>
  );
});
