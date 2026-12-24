import { useId } from "react";
import { SantaHat } from "../../../seasonal/SantaHat";

export type MascotAvatarMood = "normal" | "excited" | "focused" | "frustrated" | "rock" | "resting";

/**
 * Optional map of external PNG/WebP/sprite assets keyed by mood.
 * When provided (e.g. per-profile mascot artwork), MascotAvatar renders the image
 * seamlessly in place of the default animated 3D drum SVG without changing any callers.
 */
export type MascotAvatarAssets = Partial<Record<MascotAvatarMood, string>>;

export function MascotAvatar({
  mood = "normal",
  size = 92,
  className = "",
  assets,
  label,
  accessory = null,
}: {
  mood?: MascotAvatarMood;
  size?: number;
  className?: string;
  assets?: MascotAvatarAssets;
  label?: string;
  accessory?: "hat" | null;
}) {
  const uid = useId().replace(/:/g, "");
  const assetUrl = assets?.[mood] ?? assets?.normal;

  if (assetUrl) {
    return (
      <span
        className={`mascot-avatar is-asset is-${mood} ${className}`}
        style={{ width: size, height: size }}
        role="img"
        aria-label={label ?? `Mascote (${mood})`}
      >
        <img src={assetUrl} alt="" width={size} height={size} draggable={false} />
        {accessory === "hat" ? <SantaHat /> : null}
      </span>
    );
  }

  const shellGradId = `dm-shell-${uid}`;
  const rimGradId = `dm-rim-${uid}`;
  const headGradId = `dm-head-${uid}`;
  const stickGradId = `dm-stick-${uid}`;

  const bodyAnim =
    mood === "excited"
      ? "kids-anim-excited"
      : mood === "rock"
      ? "kids-anim-rock"
      : mood === "resting"
      ? ""
      : "kids-anim-breathe";

  const leftStickClass =
    mood === "excited"
      ? "kids-anim-stick-fast-l"
      : mood === "focused"
      ? "kids-anim-stick-tremble-l"
      : mood === "normal"
      ? "kids-anim-stick-l"
      : "";

  const rightStickClass =
    mood === "excited" || mood === "rock"
      ? "kids-anim-stick-fast-r"
      : mood === "focused"
      ? "kids-anim-stick-tremble-r"
      : mood === "normal"
      ? "kids-anim-stick-r"
      : "";

  return (
    <span className={`mascot-avatar is-svg is-${mood} ${className}`} style={{ width: size, height: size }}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 160 156"
        className="mascot-avatar-svg"
        role="img"
        aria-label={label ?? `Mascote Tamborzinho (${mood})`}
      >
        <defs>
          <linearGradient id={shellGradId} x1="0" y1="0" x2="1" y2="0.8">
            <stop offset="0%" stopColor="#FF8875" />
            <stop offset="48%" stopColor="#FF5A47" />
            <stop offset="100%" stopColor="#D93829" />
          </linearGradient>
          <linearGradient id={rimGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFF7D6" />
            <stop offset="55%" stopColor="#FCD34D" />
            <stop offset="100%" stopColor="#D97706" />
          </linearGradient>
          <radialGradient id={headGradId} cx="45%" cy="35%" r="60%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#FEF3C7" />
          </radialGradient>
          <linearGradient id={stickGradId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="100%" stopColor="#C8843B" />
          </linearGradient>
        </defs>

        <ellipse cx="80" cy="140" rx="44" ry="9" fill="rgba(15, 23, 42, 0.16)" />

        <g className={bodyAnim}>
          {mood === "normal" && (
            <g className="kids-anim-note" fill="#F59E0B" fontWeight="900">
              <text x="16" y="34" fontSize="18">♪</text>
              <text x="130" y="30" fontSize="16" fill="#EC4899">♫</text>
            </g>
          )}

          {mood === "excited" && (
            <g>
              <path
                d="M22 30 L26 18 L30 30 L42 34 L30 38 L26 50 L22 38 L10 34 Z"
                fill="#FBBF24"
                stroke="#B45309"
                strokeWidth="1.2"
              />
              <path
                d="M132 22 L135 13 L138 22 L147 25 L138 28 L135 37 L132 28 L123 25 Z"
                fill="#FBBF24"
                stroke="#B45309"
                strokeWidth="1.2"
              />
              <circle cx="144" cy="54" r="4.5" fill="#F472B6" />
              <circle cx="18" cy="58" r="4" fill="#38BDF8" />
            </g>
          )}

          {mood === "rock" && (
            <g>
              <polygon points="18,46 31,20 26,34 38,34 22,60 27,46" fill="#FACC15" stroke="#B45309" strokeWidth="1.8" />
              <polygon points="134,18 121,44 127,32 116,32 130,8 125,20" fill="#FB7185" stroke="#9F1239" strokeWidth="1.8" />
            </g>
          )}

          {mood === "frustrated" && (
            <path
              d="M28 28 C20 20, 36 12, 40 22 C43 30, 26 36, 33 43 C38 48, 48 40, 43 35"
              fill="none"
              stroke="#64748B"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
          )}

          {mood === "focused" && (
            <path
              d="M130 38 C130 38, 138 50, 138 55 C138 59, 134.5 62, 130 62 C125.5 62, 122 59, 122 55 C122 50, 130 38, 130 38 Z"
              fill="#38BDF8"
              stroke="#0284C7"
              strokeWidth="2"
            />
          )}

          {mood === "resting" && (
            <g className="kids-anim-z" fill="#38BDF8" fontWeight="900">
              <text x="116" y="34" fontSize="20">Z</text>
              <text x="131" y="20" fontSize="14" opacity="0.85">z</text>
            </g>
          )}

          <ellipse cx="58" cy="132" rx="12" ry="7" fill="#D93829" stroke="#3B1D1A" strokeWidth="2.8" />
          <ellipse cx="102" cy="132" rx="12" ry="7" fill="#D93829" stroke="#3B1D1A" strokeWidth="2.8" />

          {mood === "rock" ? (
            <g>
              <path d="M36 92 Q18 76 22 54" fill="none" stroke="#FF6B57" strokeWidth="11" strokeLinecap="round" />
              <path d="M36 92 Q18 76 22 54" fill="none" stroke="#3B1D1A" strokeWidth="2.6" strokeLinecap="round" />
              <g transform="translate(12, 34)">
                <rect x="4" y="10" width="16" height="14" rx="6" fill="#FDE68A" stroke="#3B1D1A" strokeWidth="2.4" />
                <rect x="3" y="0" width="5.5" height="14" rx="3" fill="#FDE68A" stroke="#3B1D1A" strokeWidth="2.2" />
                <rect x="15.5" y="1" width="5.5" height="13" rx="3" fill="#FDE68A" stroke="#3B1D1A" strokeWidth="2.2" />
              </g>
            </g>
          ) : mood === "frustrated" || mood === "resting" ? null : (
            <g className={leftStickClass}>
              <path
                d={mood === "excited" ? "M38 92 Q18 78 20 56" : "M38 94 Q20 90 18 76"}
                fill="none"
                stroke="#FF6B57"
                strokeWidth="11"
                strokeLinecap="round"
              />
              <path
                d={mood === "excited" ? "M38 92 Q18 78 20 56" : "M38 94 Q20 90 18 76"}
                fill="none"
                stroke="#3B1D1A"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <line
                x1={mood === "excited" ? 20 : 18}
                y1={mood === "excited" ? 56 : 76}
                x2={mood === "excited" ? 8 : 6}
                y2={mood === "excited" ? 18 : 38}
                stroke={`url(#${stickGradId})`}
                strokeWidth="6.5"
                strokeLinecap="round"
              />
              <line
                x1={mood === "excited" ? 20 : 18}
                y1={mood === "excited" ? 56 : 76}
                x2={mood === "excited" ? 8 : 6}
                y2={mood === "excited" ? 18 : 38}
                stroke="#78350F"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
              <circle
                cx={mood === "excited" ? 8 : 6}
                cy={mood === "excited" ? 18 : 38}
                r="4.6"
                fill="#FFFBEB"
                stroke="#78350F"
                strokeWidth="1.8"
              />
              <circle
                cx={mood === "excited" ? 20 : 18}
                cy={mood === "excited" ? 56 : 76}
                r="7.5"
                fill="#FDE68A"
                stroke="#3B1D1A"
                strokeWidth="2.4"
              />
            </g>
          )}

          {mood === "resting" ? null : (
            <g className={rightStickClass}>
              <path
                d={
                  mood === "excited" || mood === "rock"
                    ? "M122 92 Q142 78 140 56"
                    : mood === "frustrated"
                    ? "M122 96 Q138 106 136 118"
                    : "M122 94 Q140 90 142 76"
                }
                fill="none"
                stroke="#FF6B57"
                strokeWidth="11"
                strokeLinecap="round"
              />
              <path
                d={
                  mood === "excited" || mood === "rock"
                    ? "M122 92 Q142 78 140 56"
                    : mood === "frustrated"
                    ? "M122 96 Q138 106 136 118"
                    : "M122 94 Q140 90 142 76"
                }
                fill="none"
                stroke="#3B1D1A"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <line
                x1={mood === "excited" || mood === "rock" ? 140 : mood === "frustrated" ? 136 : 142}
                y1={mood === "excited" || mood === "rock" ? 56 : mood === "frustrated" ? 118 : 76}
                x2={mood === "excited" || mood === "rock" ? 152 : 154}
                y2={mood === "excited" || mood === "rock" ? 18 : mood === "frustrated" ? 132 : 38}
                stroke={`url(#${stickGradId})`}
                strokeWidth="6.5"
                strokeLinecap="round"
              />
              <line
                x1={mood === "excited" || mood === "rock" ? 140 : mood === "frustrated" ? 136 : 142}
                y1={mood === "excited" || mood === "rock" ? 56 : mood === "frustrated" ? 118 : 76}
                x2={mood === "excited" || mood === "rock" ? 152 : 154}
                y2={mood === "excited" || mood === "rock" ? 18 : mood === "frustrated" ? 132 : 38}
                stroke="#78350F"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
              <circle
                cx={mood === "excited" || mood === "rock" ? 152 : 154}
                cy={mood === "excited" || mood === "rock" ? 18 : mood === "frustrated" ? 132 : 38}
                r="4.6"
                fill="#FFFBEB"
                stroke="#78350F"
                strokeWidth="1.8"
              />
              <circle
                cx={mood === "excited" || mood === "rock" ? 140 : mood === "frustrated" ? 136 : 142}
                cy={mood === "excited" || mood === "rock" ? 56 : mood === "frustrated" ? 118 : 76}
                r="7.5"
                fill="#FDE68A"
                stroke="#3B1D1A"
                strokeWidth="2.4"
              />
            </g>
          )}

          <ellipse cx="80" cy="120" rx="46" ry="15" fill={`url(#${rimGradId})`} stroke="#3B1D1A" strokeWidth="3" />
          <path
            d="M34 58 V118 A46 15 0 0 0 126 118 V58 Z"
            fill={`url(#${shellGradId})`}
            stroke="#3B1D1A"
            strokeWidth="3"
          />
          <path d="M42 68 V112 C42 112, 50 116, 53 116 V68 Z" fill="rgba(255, 255, 255, 0.28)" />
          <rect x="38" y="80" width="7" height="17" rx="3.5" fill="#FEF08A" stroke="#3B1D1A" strokeWidth="2" />
          <rect x="115" y="80" width="7" height="17" rx="3.5" fill="#FEF08A" stroke="#3B1D1A" strokeWidth="2" />

          <ellipse cx="80" cy="58" rx="48" ry="16" fill={`url(#${rimGradId})`} stroke="#3B1D1A" strokeWidth="3" />
          <ellipse cx="80" cy="56" rx="40" ry="11.5" fill={`url(#${headGradId})`} stroke="#E5C07B" strokeWidth="1.6" />
          <ellipse cx="68" cy="52" rx="18" ry="4" fill="rgba(255,255,255,0.75)" />

          <ellipse cx="52" cy="100" rx="8" ry="4.8" fill={mood === "frustrated" ? "#FB7185" : "#FDA4AF"} opacity="0.9" />
          <ellipse cx="108" cy="100" rx="8" ry="4.8" fill={mood === "frustrated" ? "#FB7185" : "#FDA4AF"} opacity="0.9" />

          {mood === "resting" ? (
            <g stroke="#291512" strokeWidth="3.4" strokeLinecap="round" fill="none">
              <path d="M55 89 Q63 96 71 89" />
              <path d="M89 89 Q97 96 105 89" />
            </g>
          ) : mood === "frustrated" ? (
            <g stroke="#291512" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" fill="none">
              <path d="M57 84 L67 89 L57 94" />
              <path d="M103 84 L93 89 L103 94" />
            </g>
          ) : mood === "rock" ? (
            <g>
              <path
                d="M48 87 L56 80 L64 73 L70 81 L78 83 L72 90 L73 99 L64 95 L55 99 L57 90 Z"
                fill="#1E1B4B"
                stroke="#FACC15"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              <path
                d="M82 83 L90 81 L96 73 L104 80 L112 87 L103 90 L105 99 L96 95 L87 99 L88 90 Z"
                fill="#1E1B4B"
                stroke="#FACC15"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              <line x1="74" y1="86" x2="86" y2="86" stroke="#FACC15" strokeWidth="3" />
            </g>
          ) : (
            <g className="kids-anim-blink">
              <ellipse cx="63" cy="88" rx="9" ry="10.2" fill="#FFFFFF" stroke="#291512" strokeWidth="2.4" />
              <ellipse cx="64" cy="89" rx="6.2" ry="7.2" fill="#3B1D1A" />
              <circle cx="61.5" cy="85.5" r="2.8" fill="#FFFFFF" />
              <circle cx="66.5" cy="91.5" r="1.3" fill="#FFFFFF" />
              {mood === "excited" && (
                <path d="M64 87 L65.2 84.5 L66.4 87 L69 88.2 L66.4 89.4 L65.2 92 L64 89.4 L61.5 88.2 Z" fill="#FDE047" />
              )}

              <ellipse cx="97" cy="88" rx="9" ry="10.2" fill="#FFFFFF" stroke="#291512" strokeWidth="2.4" />
              <ellipse cx="96" cy="89" rx="6.2" ry="7.2" fill="#3B1D1A" />
              <circle cx="93.5" cy="85.5" r="2.8" fill="#FFFFFF" />
              <circle cx="98.5" cy="91.5" r="1.3" fill="#FFFFFF" />
              {mood === "excited" && (
                <path d="M96 87 L97.2 84.5 L98.4 87 L101 88.2 L98.4 89.4 L97.2 92 L96 89.4 L93.5 88.2 Z" fill="#FDE047" />
              )}

              {mood === "focused" ? (
                <g stroke="#291512" strokeWidth="3" strokeLinecap="round">
                  <line x1="54" y1="74" x2="70" y2="79" />
                  <line x1="106" y1="74" x2="90" y2="79" />
                </g>
              ) : (
                <g stroke="#291512" strokeWidth="2.6" strokeLinecap="round" fill="none">
                  <path d="M56 75 Q63 71 70 75" />
                  <path d="M90 75 Q97 71 104 75" />
                </g>
              )}
            </g>
          )}

          {mood === "excited" || mood === "rock" ? (
            <g>
              <path
                d="M67 101 Q80 118 93 101 Z"
                fill="#7F1D1D"
                stroke="#291512"
                strokeWidth="2.6"
                strokeLinejoin="round"
              />
              <path d="M72 108 Q80 113 88 108 Q80 104 72 108 Z" fill="#FB7185" />
            </g>
          ) : mood === "focused" ? (
            <path d="M72 104 Q80 101 88 105" fill="none" stroke="#291512" strokeWidth="3" strokeLinecap="round" />
          ) : mood === "frustrated" ? (
            <path d="M70 107 Q80 99 90 107" fill="none" stroke="#291512" strokeWidth="3" strokeLinecap="round" />
          ) : mood === "resting" ? (
            <path d="M73 102 Q80 107 87 102" fill="none" stroke="#291512" strokeWidth="2.8" strokeLinecap="round" />
          ) : (
            <path
              d="M69 100 Q80 113 91 100 Z"
              fill="#881337"
              stroke="#291512"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
          )}

          {mood === "frustrated" && (
            <g>
              <path d="M36 96 Q40 76 62 74" fill="none" stroke="#FF6B57" strokeWidth="10" strokeLinecap="round" />
              <path d="M36 96 Q40 76 62 74" fill="none" stroke="#3B1D1A" strokeWidth="2.5" strokeLinecap="round" />
              <ellipse cx="66" cy="75" rx="9" ry="7.5" fill="#FDE68A" stroke="#3B1D1A" strokeWidth="2.4" />
            </g>
          )}

          {mood === "resting" && (
            <g strokeLinecap="round">
              <line x1="50" y1="118" x2="110" y2="105" stroke={`url(#${stickGradId})`} strokeWidth="6" />
              <line x1="50" y1="118" x2="110" y2="105" stroke="#78350F" strokeWidth="1.5" />
              <line x1="110" y1="118" x2="50" y2="105" stroke={`url(#${stickGradId})`} strokeWidth="6" />
              <line x1="110" y1="118" x2="50" y2="105" stroke="#78350F" strokeWidth="1.5" />
            </g>
          )}
        </g>
      </svg>
      {accessory === "hat" ? <SantaHat /> : null}
    </span>
  );
}
