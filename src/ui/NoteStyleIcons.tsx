import type { CSSProperties } from "react";

export type IconTheme = "dark" | "infantil";
export type NoteDisplayStyle = "shapes" | "notation" | "instruments";

export interface NoteStyleIconProps {
  readonly theme?: IconTheme;
  readonly size?: number | string;
  readonly color?: string;
  readonly className?: string;
  readonly style?: CSSProperties;
}

const OUTLINE_INFANTIL = "#1E1B2E";

/** Formas: kick bar, snare circle, cymbal diamond. */
export function IconNoteShapes({
  theme = "dark",
  size = 24,
  color,
  className,
  style,
}: NoteStyleIconProps) {
  const isInfantil = theme === "infantil";
  const barColor = color ?? "#F97316";
  const circleColor = color ?? "#EF4444";
  const diamondColor = color ?? "#EAB308";

  if (isInfantil) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        className={className}
        style={style}
        aria-hidden="true"
      >
        <g stroke={OUTLINE_INFANTIL} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
          <circle cx="10.5" cy="10.5" r="5.5" fill={circleColor} />
          <circle cx="8.8" cy="8.6" r="1.4" fill="#FFFFFF" fillOpacity="0.55" stroke="none" />
          <path d="M22.5 9.5 L28 15 L22.5 20.5 L17 15 Z" fill={diamondColor} />
          <path d="M22.5 11.4 L25.2 14.1 L22.5 15.2 L19.8 14.1 Z" fill="#FFFFFF" fillOpacity="0.45" stroke="none" />
          <rect x="4.5" y="20" width="13.5" height="6.2" rx="3.1" fill={barColor} />
          <line x1="7.2" y1="22" x2="15.2" y2="22" stroke="#FFFFFF" strokeOpacity="0.5" strokeWidth="1.4" />
        </g>
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      style={style}
      aria-hidden="true"
    >
      <circle
        cx="10.5"
        cy="10.5"
        r="4.8"
        fill={color ? `${color}30` : `${circleColor}35`}
        stroke={circleColor}
        strokeWidth="2.2"
      />
      <path
        d="M22.5 10 L27.5 15 L22.5 20 L17.5 15 Z"
        fill={color ? `${color}30` : `${diamondColor}35`}
        stroke={diamondColor}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <rect
        x="5"
        y="20.5"
        width="13"
        height="5.2"
        rx="2.6"
        fill={color ? `${color}30` : `${barColor}35`}
        stroke={barColor}
        strokeWidth="2.2"
      />
    </svg>
  );
}

/** Notação: cymbal X plus filled drum noteheads. */
export function IconNoteNotation({
  theme = "dark",
  size = 24,
  color,
  className,
  style,
}: NoteStyleIconProps) {
  const isInfantil = theme === "infantil";
  const cymbalColor = color ?? "#EAB308";
  const snareColor = color ?? "#EF4444";
  const kickColor = color ?? "#F97316";

  if (isInfantil) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        className={className}
        style={style}
        aria-hidden="true"
      >
        <g stroke={OUTLINE_INFANTIL} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18.5 6.5 L26.5 14.5 M26.5 6.5 L18.5 14.5" stroke={OUTLINE_INFANTIL} strokeWidth="5.4" />
          <path d="M18.5 6.5 L26.5 14.5 M26.5 6.5 L18.5 14.5" stroke={cymbalColor} strokeWidth="2.6" />
          <ellipse cx="10.5" cy="14.5" rx="5.2" ry="3.8" transform="rotate(-18 10.5 14.5)" fill={snareColor} />
          <ellipse cx="9.4" cy="13.5" rx="1.8" ry="1" transform="rotate(-18 9.4 13.5)" fill="#FFFFFF" fillOpacity="0.5" stroke="none" />
          <ellipse cx="18.5" cy="23.5" rx="5.4" ry="3.9" transform="rotate(-18 18.5 23.5)" fill={kickColor} />
          <ellipse cx="17.4" cy="22.5" rx="1.8" ry="1" transform="rotate(-18 17.4 22.5)" fill="#FFFFFF" fillOpacity="0.5" stroke="none" />
        </g>
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      style={style}
      aria-hidden="true"
    >
      <path d="M19 6.5 L26.5 14 M26.5 6.5 L19 14" stroke={cymbalColor} strokeWidth="2.6" strokeLinecap="round" />
      <ellipse cx="10.5" cy="14.5" rx="4.8" ry="3.4" transform="rotate(-18 10.5 14.5)" fill={snareColor} />
      <ellipse cx="18.5" cy="23.5" rx="5" ry="3.5" transform="rotate(-18 18.5 23.5)" fill={kickColor} />
    </svg>
  );
}

/** Instrumentos: a small drum kit. */
export function IconNoteInstruments({
  theme = "dark",
  size = 24,
  color,
  className,
  style,
}: NoteStyleIconProps) {
  const isInfantil = theme === "infantil";
  const kickColor = color ?? "#F97316";
  const snareColor = color ?? "#EF4444";
  const tomColor = color ?? "#A855F7";
  const hihatColor = color ?? "#EAB308";
  const crashColor = color ?? "#22C55E";
  const floorColor = color ?? "#14B8A6";

  if (isInfantil) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        className={className}
        style={style}
        aria-hidden="true"
      >
        <g stroke={OUTLINE_INFANTIL} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="6.5" y1="9.5" x2="6.5" y2="26.5" stroke="#94A3B8" strokeWidth="2" />
          <line x1="25.5" y1="8" x2="25.5" y2="26.5" stroke="#94A3B8" strokeWidth="2" />
          <ellipse cx="6.5" cy="10.2" rx="4.5" ry="1.8" fill={hihatColor} />
          <ellipse cx="25.5" cy="8.5" rx="5" ry="2" transform="rotate(14 25.5 8.5)" fill={crashColor} />
          <rect x="13" y="10.5" width="6" height="4.5" rx="1.4" fill={tomColor} />
          <rect x="4" y="16.5" width="6.8" height="5" rx="1.5" fill={snareColor} />
          <ellipse cx="7.4" cy="16.5" rx="3.4" ry="1.1" fill="#FAF4E6" />
          <rect x="21.2" y="17.5" width="6.8" height="6.8" rx="1.5" fill={floorColor} />
          <ellipse cx="24.6" cy="17.5" rx="3.4" ry="1.1" fill="#FAF4E6" />
          <circle cx="16" cy="21.2" r="6.6" fill={kickColor} />
          <circle cx="16" cy="21.2" r="4.5" fill="#FAF4E6" />
          <circle cx="16" cy="22.8" r="1.4" fill={OUTLINE_INFANTIL} stroke="none" />
        </g>
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      style={style}
      aria-hidden="true"
    >
      <g strokeLinecap="round" strokeLinejoin="round">
        <line x1="6.5" y1="10" x2="6.5" y2="26.5" stroke={color ?? "#94A3B8"} strokeWidth="1.8" />
        <line x1="25.5" y1="8.5" x2="25.5" y2="26.5" stroke={color ?? "#94A3B8"} strokeWidth="1.8" />
        <ellipse cx="6.5" cy="10" rx="4.3" ry="1.6" fill={`${hihatColor}30`} stroke={hihatColor} strokeWidth="1.9" />
        <ellipse
          cx="25.5"
          cy="8.5"
          rx="4.8"
          ry="1.8"
          transform="rotate(14 25.5 8.5)"
          fill={`${crashColor}30`}
          stroke={crashColor}
          strokeWidth="1.9"
        />
        <rect x="13.2" y="10.5" width="5.6" height="4" rx="1" fill={`${tomColor}30`} stroke={tomColor} strokeWidth="1.8" />
        <rect x="4" y="16.5" width="6.4" height="4.6" rx="1.2" fill={`${snareColor}30`} stroke={snareColor} strokeWidth="1.9" />
        <rect x="21.6" y="17.5" width="6.4" height="6.4" rx="1.2" fill={`${floorColor}30`} stroke={floorColor} strokeWidth="1.9" />
        <circle cx="16" cy="21.2" r="6.4" fill={`${kickColor}28`} stroke={kickColor} strokeWidth="2.1" />
        <circle cx="16" cy="21.2" r="3.4" stroke={kickColor} strokeWidth="1.4" />
      </g>
    </svg>
  );
}

export function NoteStyleIcon({
  styleId,
  ...props
}: NoteStyleIconProps & { readonly styleId: NoteDisplayStyle }) {
  switch (styleId) {
    case "shapes":
      return <IconNoteShapes {...props} />;
    case "notation":
      return <IconNoteNotation {...props} />;
    case "instruments":
      return <IconNoteInstruments {...props} />;
  }
}
