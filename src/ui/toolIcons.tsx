export function MenuIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
      <path d="M8 5l12 7-12 7z" fill="currentColor" />
    </svg>
  );
}

export function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
      <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" />
    </svg>
  );
}

export function StopIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" />
    </svg>
  );
}

/** Perspective 3D highway trapezoid. */
export function PerspectiveHighwayIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d="M8 4h8l5 16H3L8 4z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M10.2 8h3.6M9.2 13h5.6M8 18h8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

/** Flat 2D highway lanes. */
export function FlatHighwayIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <rect x="4" y="4" width="16" height="16" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M9.3 4v16M14.7 4v16" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="6.7" cy="9" r="1.3" fill="currentColor" />
      <circle cx="12" cy="14" r="1.3" fill="currentColor" />
      <circle cx="17.3" cy="11" r="1.3" fill="currentColor" />
    </svg>
  );
}

/** Five-line staff with a note, used for sheet-only view. */
export function FiveLineStaffIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d="M3.5 6.5h17M3.5 9.5h17M3.5 12.5h17M3.5 15.5h17M3.5 18.5h17" stroke="currentColor" strokeWidth="1.35" />
      <ellipse cx="9" cy="15.5" rx="2.4" ry="1.8" fill="currentColor" />
      <path d="M11.3 15.5V6.2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

/** Compact one-line rhythm strip. */
export function CompactStaffIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <rect x="3" y="9" width="18" height="6" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="8" cy="12" r="1.5" fill="currentColor" />
      <circle cx="12" cy="12" r="1.5" fill="currentColor" />
      <circle cx="16" cy="12" r="1.5" fill="currentColor" />
    </svg>
  );
}

/** Expanded full staff / grid. */
export function ExpandedStaffIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <rect x="3.5" y="3.5" width="17" height="17" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="M6 8h12M6 11h12M6 14h12M6 17h12" stroke="currentColor" strokeWidth="1.3" />
      <circle cx="9.5" cy="14" r="1.4" fill="currentColor" />
    </svg>
  );
}

/** Show or hide the auxiliary staff panel beside the highway (side-split layout). */
export function StaffPanelIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <rect x="3" y="4.5" width="8.5" height="15" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <rect x="13" y="4.5" width="8" height="15" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M15 9h4M15 12h4M15 15h3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

/** Move the auxiliary staff panel to the bottom dock below the highway. */
export function BottomStaffPanelIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <rect x="3.5" y="3.5" width="17" height="9" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <rect x="3.5" y="14" width="17" height="6.5" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M6.5 16.5h11M6.5 18.5h8" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Top-bar toggle for showing or hiding the auxiliary sheet music panel:
 * - visible = true  -> musical staff with an explicit "X" badge (clicking hides the sheet)
 * - visible = false -> clean musical staff without "X" (clicking shows the sheet)
 */
export function StaffVisibilityIcon({ visible }: { visible: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="22"
      height="22"
      aria-hidden="true"
      data-staff-visibility={visible ? "hide" : "show"}
    >
      <path
        d="M3 6h18M3 9h18M3 12h18M3 15h11M3 18h10"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
      <ellipse cx="8.2" cy="15" rx="2.3" ry="1.7" fill="currentColor" />
      <path d="M10.4 15V5.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      {visible ? (
        <g data-staff-x-badge="1">
          <circle cx="17.8" cy="17.4" r="4.6" fill="#dc2626" stroke="#ffffff" strokeWidth="1.2" />
          <path
            d="M15.8 15.4l4 4M19.8 15.4l-4 4"
            stroke="#ffffff"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </g>
      ) : (
        <path d="M14 15h7M13 18h8" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
      )}
    </svg>
  );
}

/** Collapse the open staff panel. */
export function CollapsePanelIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d="M14.5 6.5L9 12l5.5 5.5" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M18 5.5v13" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
    </svg>
  );
}

/** Fork / copy-edit a song into Estúdio. */
export function CopyEditIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <rect x="7.5" y="3.5" width="11" height="13" rx="2" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <rect x="4.5" y="7.5" width="11" height="13" rx="2" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="M8 16.2V18h1.8L15 12.8 13.2 11 8 16.2z" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

export function BackIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d="M15 5.5L8.5 12 15 18.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function SaveIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d="M5 4.5h11.5L19.5 8v11.5H5z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M8 4.5v5h7v-5M8 19.5v-6h8v6" fill="none" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  );
}

export function UndoIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d="M8 8H5.5V5.5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5.8 8A7 7 0 1 1 7 17.2" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}

export function RedoIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d="M16 8h2.5V5.5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M18.2 8A7 7 0 1 0 17 17.2" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}

export function ExportIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d="M12 4.5v10" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
      <path d="M8.2 8.2L12 4.5l3.8 3.7" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5 14.5v4.5h14v-4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

export function ImportIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d="M12 14.5v-10" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
      <path d="M8.2 10.8L12 14.5l3.8-3.7" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5 14.5v4.5h14v-4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

export function DuplicateIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <rect x="8" y="4" width="11" height="13" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <rect x="5" y="7" width="11" height="13" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

export function ClearIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d="M5 7h14M9.5 7V5.5h5V7M8 7l.8 12h6.4L16 7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

export function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d="M5 7.5h14M9 7.5V5.5h6v2M8 7.5l.7 12h6.6l.7-12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M10.2 11v5.5M13.8 11v5.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function PlusIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d="M12 5.5v13M5.5 12h13" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function RecordIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <circle cx="12" cy="12" r="6.2" fill="currentColor" />
    </svg>
  );
}

export function MixIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d="M6 4.5v15M12 4.5v15M18 4.5v15" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="6" cy="9" r="2.3" fill="currentColor" />
      <circle cx="12" cy="14.5" r="2.3" fill="currentColor" />
      <circle cx="18" cy="8" r="2.3" fill="currentColor" />
    </svg>
  );
}

export function SoundIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d="M5 10h3l5-4v12l-5-4H5z" fill="currentColor" />
      <path d="M16 9a4 4 0 0 1 0 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function MidiIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <circle cx="7" cy="15" r="2.2" fill="currentColor" />
      <circle cx="12" cy="11" r="2.2" fill="currentColor" />
      <circle cx="17" cy="15" r="2.2" fill="currentColor" />
    </svg>
  );
}

export function PencilIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M4 16.5V20h3.5L18 9.5 14.5 6 4 16.5z" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M13 7.5l3.5 3.5" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

export function EraserIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path d="M4.8 15.2 13.6 6.4a2 2 0 0 1 2.8 0l3.2 3.2a2 2 0 0 1 0 2.8L12.4 19.6H8.2L4.8 16.2a1.4 1.4 0 0 1 0-1z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M8.4 19.6h11.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function GamepadIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <rect x="2.8" y="7.2" width="18.4" height="10.4" rx="4.2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8 10.4v4M6 12.4h4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <circle cx="15.2" cy="11.4" r="1.05" fill="currentColor" />
      <circle cx="17.4" cy="13.6" r="1.05" fill="currentColor" />
    </svg>
  );
}

export function LockIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <rect x="5.5" y="10.5" width="13" height="9" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8.2 10.5V8.2a3.8 3.8 0 0 1 7.6 0v2.3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function GlobeIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M4.4 12h15.2M12 4.2c2.4 2.4 3.6 5 3.6 7.8s-1.2 5.4-3.6 7.8c-2.4-2.4-3.6-5-3.6-7.8s1.2-5.4 3.6-7.8z" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

/** Exclamation warning icon used next to a copied song's title in the Editor. */
export function WarningIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M12 7.2v5.8" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
      <circle cx="12" cy="16.4" r="1.25" fill="currentColor" />
    </svg>
  );
}

/** Enter fullscreen (Maximize2-style outward corner arrows). */
export function Maximize2Icon() {
  return (
    <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true">
      <path
        d="M15 4h5v5M20 4l-6 6M9 20H4v-5M4 20l6-6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Exit fullscreen (Minimize2-style inward corner arrows). */
export function Minimize2Icon() {
  return (
    <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true">
      <path
        d="M14 10V5M14 10h5M14 10l6-6M10 14v5M10 14H5M10 14l-6 6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Continuous horizontal rolling staff flow icon (bottom sheet strip). */
export function RollingStaffIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path
        d="M3 7h18M3 11h18M3 15h18"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.7"
      />
      <path
        d="M19 19H6m0 0 3-2.6M6 19l3 2.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <line x1="8" y1="5" x2="8" y2="16.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

/** Fixed paged-line staff flow icon (measures stay still per line, needle advances then flips page). */
export function PagedStaffIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <rect x="3" y="5.5" width="18" height="10" rx="2.2" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="M3.5 9h17M3.5 12h17M12 5.5v10"
        stroke="currentColor"
        strokeWidth="1.4"
        opacity="0.8"
      />
      <path
        d="M8 19h8m0 0-2.5-2.2M16 19l-2.5 2.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Bracketed passage selection icon for 2-tap "Marcar trecho" mode. */
export function RangeBracketIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path
        d="M8.5 5H5.5v14h3M15.5 5h3v14h-3"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M9.5 12h5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray="2 2.2"
      />
    </svg>
  );
}
