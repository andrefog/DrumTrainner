import handKidsUrl from "../assets/icons/handkids.svg";
import type { ExperienceMode, ThemeId } from "../theme/themes";

type IconProps = { size?: number };

export function LoopIcon({ size = 26 }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d="M16.2 7.2A5.2 5.2 0 0 0 8 8.4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M16.4 3.8v3.8h-3.8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M7.8 16.8A5.2 5.2 0 0 0 16 15.6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M7.6 20.2v-3.8h3.8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function MetronomeIcon({ size = 26 }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d="M9 21h6L13.2 4.2h-2.4L9 21z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <path d="M12 20.5 16.2 8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path d="M9.2 14.5h5.6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function HeadphonesIcon({ size = 26 }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d="M4.5 13a7.5 7.5 0 0 1 15 0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <rect x="3" y="12.5" width="4.2" height="7" rx="1.4" fill="currentColor" />
      <rect x="16.8" y="12.5" width="4.2" height="7" rx="1.4" fill="currentColor" />
    </svg>
  );
}

export function NoteIcon({ size = 26 }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <circle cx="7.2" cy="16.6" r="2.7" fill="currentColor" />
      <path d="M9.8 16.6V5.2l8.2 2.1v7.2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="15.6" cy="14.6" r="2.3" fill="currentColor" />
    </svg>
  );
}

export function SpeakerOffIcon({ size = 22 }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d="M4 10h3.2L11 6.5v11L7.2 14H4z" fill="currentColor" />
      <path d="M15 9.5 20 14.5M20 9.5 15 14.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Sticking (Mãos / Mãos Auto) button icon:
 * - Kids experienceMode: renders `src/assets/icons/handkids.svg` via <img> (isolated SVG document -> zero defs/id conflicts).
 * - Adult experienceMode: ALWAYS renders the clean `handadult.svg` inline with `stroke="currentColor"` and explicit `fill="none"`,
 *   regardless of the chosen color theme (e.g. Adult + Rosinha Pop still gets the crisp adult icon).
 */
export function HandsIcon({
  size = 24,
  experienceMode = "adult",
}: IconProps & { experienceMode?: ExperienceMode; theme?: ThemeId }) {
  if (experienceMode === "kids") {
    return (
      <img
        src={handKidsUrl}
        width={size}
        height={size}
        alt=""
        draggable={false}
        aria-hidden="true"
        className="hands-icon-kids"
      />
    );
  }
  return (
    <svg
      className="hands-icon-adult"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path
        fill="none"
        d="M7.2 14.7V5a1.6 1.6 0 0 1 3.2 0v6.2V3.8a1.6 1.6 0 0 1 3.2 0v7.4V4.8a1.6 1.6 0 0 1 3.2 0V12V7.6a1.6 1.6 0 0 1 3.2 0v7.6a6.4 6.4 0 0 1-6.4 6.4H12c-2.8 0-4.4-1-5.6-2.8L3.3 14a1.5 1.5 0 0 1 2.4-1.6l1.5 2.3Z"
      />
    </svg>
  );
}
