import type { PartyStickerIconId } from "./partyModel";

/**
 * Illustrated percussion SVG badges for stickers and unlocked units on the Rest/Party summary modal.
 * Scalable via `viewBox` (zero external network fetches, theme-safe).
 */
export function PartyStickerIcon({
  kind,
  size = 40,
}: {
  kind: PartyStickerIconId;
  size?: number;
}) {
  switch (kind) {
    case "gold_snare":
      return (
        <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
          <ellipse cx="24" cy="22" rx="15" ry="6" fill="#fef08a" stroke="#b45309" strokeWidth="2" />
          <path d="M9 22 v10 c0 3.3 6.7 6 15 6 s15-2.7 15-6 v-10" fill="#f59e0b" stroke="#b45309" strokeWidth="2" />
          <path
            d="M24 6 l2.5 5 5.5.8-4 3.8 1 5.4-5-2.6-5 2.6 1-5.4-4-3.8 5.5-.8z"
            fill="#facc15"
            stroke="#92400e"
            strokeWidth="1.5"
          />
        </svg>
      );
    case "eighth_snare":
      return (
        <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
          <ellipse cx="22" cy="27" rx="13" ry="5" fill="#f8fafc" stroke="#0f172a" strokeWidth="2" />
          <path d="M9 27 v8 c0 2.8 5.8 5 13 5 s13-2.2 13-5 v-8" fill="#ef4444" stroke="#7f1d1d" strokeWidth="2" />
          <path
            d="M30 22 v-13 l11-2 v11"
            fill="none"
            stroke="#0284c7"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="28" cy="22" r="3" fill="#0284c7" />
          <circle cx="39" cy="18" r="3" fill="#0284c7" />
        </svg>
      );
    case "rest_pause":
      return (
        <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
          <ellipse cx="24" cy="28" rx="13" ry="5" fill="#f8fafc" stroke="#4c1d95" strokeWidth="2" />
          <path d="M11 28 v7 c0 2.8 5.8 5 13 5 s13-2.2 13-5 v-7" fill="#8b5cf6" stroke="#4c1d95" strokeWidth="2" />
          <rect x="19" y="9" width="3.5" height="12" rx="1.5" fill="#7c3aed" />
          <rect x="25.5" y="9" width="3.5" height="12" rx="1.5" fill="#7c3aed" />
        </svg>
      );
    case "snare_pause":
      return (
        <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
          <ellipse cx="22" cy="28" rx="13" ry="5" fill="#f8fafc" stroke="#0369a1" strokeWidth="2" />
          <path d="M9 28 v7 c0 2.8 5.8 5 13 5 s13-2.2 13-5 v-7" fill="#0ea5e9" stroke="#0369a1" strokeWidth="2" />
          <circle cx="35" cy="14" r="7" fill="#e0f2fe" stroke="#0284c7" strokeWidth="2" />
          <path
            d="M33 11 l4 3-4 3"
            fill="none"
            stroke="#0284c7"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "gold_kick":
      return (
        <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
          <circle cx="24" cy="25" r="15" fill="#fde047" stroke="#b45309" strokeWidth="2.5" />
          <circle cx="24" cy="25" r="10.5" fill="#fef9c3" stroke="#d97706" strokeWidth="1.8" />
          <path d="M13 38 l-3 5 M35 38 l3 5" stroke="#78350f" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="24" cy="25" r="3" fill="#d97706" />
        </svg>
      );
    case "accent_snare":
      return (
        <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
          <ellipse cx="24" cy="28" rx="13" ry="5" fill="#f8fafc" stroke="#9f1239" strokeWidth="2" />
          <path d="M11 28 v7 c0 2.8 5.8 5 13 5 s13-2.2 13-5 v-7" fill="#f43f5e" stroke="#9f1239" strokeWidth="2" />
          <path
            d="M18 11 l12 4-12 4"
            fill="none"
            stroke="#e11d48"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "kick_snare":
      return (
        <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
          <circle cx="19" cy="26" r="12" fill="#f97316" stroke="#7c2d12" strokeWidth="2" />
          <circle cx="19" cy="26" r="7.5" fill="#ffedd5" />
          <ellipse cx="33" cy="29" rx="9" ry="3.8" fill="#f8fafc" stroke="#0f766e" strokeWidth="1.8" />
          <path d="M24 29 v7 c0 2 4 3.5 9 3.5 s9-1.5 9-3.5 v-7" fill="#14b8a6" stroke="#0f766e" strokeWidth="1.8" />
        </svg>
      );
    case "hihat_shine":
      return (
        <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
          <line x1="24" y1="8" x2="24" y2="41" stroke="#64748b" strokeWidth="2.5" strokeLinecap="round" />
          <ellipse cx="24" cy="22" rx="16" ry="4.5" fill="#facc15" stroke="#a16207" strokeWidth="2" />
          <ellipse cx="24" cy="26" rx="15" ry="4" fill="#eab308" stroke="#a16207" strokeWidth="1.8" />
          <path d="M36 9 l1.5 3.5 3.5 1.5-3.5 1.5-1.5 3.5-1.5-3.5-3.5-1.5 3.5-1.5z" fill="#fde047" />
        </svg>
      );
    case "rock_band":
      return (
        <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
          <circle cx="24" cy="30" r="9" fill="#ef4444" stroke="#7f1d1d" strokeWidth="2" />
          <circle cx="24" cy="30" r="5.5" fill="#fee2e2" />
          <rect x="13" y="15" width="9" height="8" rx="2" fill="#ec4899" stroke="#831843" strokeWidth="1.6" />
          <rect x="26" y="15" width="9" height="8" rx="2" fill="#ec4899" stroke="#831843" strokeWidth="1.6" />
          <ellipse cx="11" cy="11" rx="7" ry="2.2" fill="#facc15" stroke="#a16207" strokeWidth="1.4" />
          <ellipse cx="37" cy="11" rx="7" ry="2.2" fill="#facc15" stroke="#a16207" strokeWidth="1.4" />
        </svg>
      );
    case "first_groove":
      return (
        <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
          <circle cx="24" cy="29" r="10" fill="#22c55e" stroke="#14532d" strokeWidth="2" />
          <circle cx="24" cy="29" r="6" fill="#dcfce7" />
          <path d="M12 19 l10-9 M36 19 l-10-9" stroke="#d97706" strokeWidth="3" strokeLinecap="round" />
          <circle cx="22" cy="10" r="2.5" fill="#fde047" />
          <circle cx="26" cy="10" r="2.5" fill="#fde047" />
        </svg>
      );
    case "tom_fill":
      return (
        <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
          <ellipse cx="15" cy="23" rx="8.5" ry="3.5" fill="#f8fafc" stroke="#6b21a8" strokeWidth="1.8" />
          <path d="M6.5 23 v9 c0 2 3.8 3.5 8.5 3.5 s8.5-1.5 8.5-3.5 v-9" fill="#c084fc" stroke="#6b21a8" strokeWidth="1.8" />
          <ellipse cx="33" cy="26" rx="9" ry="3.8" fill="#f8fafc" stroke="#6b21a8" strokeWidth="1.8" />
          <path d="M24 26 v9 c0 2 4 3.5 9 3.5 s9-1.5 9-3.5 v-9" fill="#a855f7" stroke="#6b21a8" strokeWidth="1.8" />
          <path d="M16 14 q8-6 16 1" fill="none" stroke="#ec4899" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    case "streak_fire":
      return (
        <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
          <path
            d="M25 6 C25 14 15 17 15 27 C15 34.5 19.8 40 26 40 C32.5 40 37 34.8 37 28 C37 22 33 17 31 14 C30.5 18 28.5 20 27 20 C29 15 28 10 25 6 Z"
            fill="#f97316"
            stroke="#9a3412"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M24.5 21 C24.5 26 20 27.5 20 32 C20 35.5 22.5 38 25.5 38 C28.5 38 31 35.5 31 32 C31 28.5 27.5 25 24.5 21 Z"
            fill="#fde047"
          />
        </svg>
      );
    case "tom_sticks":
    default:
      return (
        <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
          <line x1="12" y1="36" x2="36" y2="12" stroke="#d97706" strokeWidth="4" strokeLinecap="round" />
          <line x1="36" y1="36" x2="12" y2="12" stroke="#f59e0b" strokeWidth="4" strokeLinecap="round" />
          <circle cx="37" cy="11" r="3" fill="#fef08a" />
          <circle cx="11" cy="11" r="3" fill="#fef08a" />
          <path d="M24 20 l1.5 3.5 3.5 1.5-3.5 1.5-1.5 3.5-1.5-3.5-3.5-1.5 3.5-1.5z" fill="#38bdf8" />
        </svg>
      );
  }
}
