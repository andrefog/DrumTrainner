import { useId } from "react";
import "./platinumStar.css";

type Props = {
  size?: number;
  label?: string;
  showText?: boolean;
  text?: string;
  className?: string;
};

/**
 * Single larger glowing pulsing star indicating mastery / Platinum status
 * on a training drill or Learn lesson (works across all 4 themes).
 */
export function PlatinumStar({
  size = 28,
  label = "Platina — 100% de acerto",
  showText = false,
  text = "Platina",
  className = "",
}: Props) {
  const uid = useId().replace(/:/g, "");
  const gradId = `plat-grad-${uid}`;
  const shineId = `plat-shine-${uid}`;

  return (
    <span
      className={`platinum-star-wrap${showText ? " has-label" : ""}${className ? ` ${className}` : ""}`}
      role="img"
      aria-label={label}
      title={label}
    >
      <svg
        className="platinum-star-svg"
        width={size}
        height={size}
        viewBox="0 0 36 36"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="32%" stopColor="#fef08a" />
            <stop offset="68%" stopColor="#38bdf8" />
            <stop offset="100%" stopColor="#e0e7ff" />
          </linearGradient>
          <radialGradient id={shineId} cx="42%" cy="34%" r="52%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </radialGradient>
        </defs>
        <path
          d="M18 2.4 22.7 11.9 33.2 13.4 25.6 20.8 27.4 31.3 18 26.3 8.6 31.3 10.4 20.8 2.8 13.4 13.3 11.9Z"
          fill={`url(#${gradId})`}
          stroke="#f8fafc"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path
          d="M18 4.4 21.8 12.2 30.4 13.4 24.2 19.5 25.6 28 18 24 10.4 28 11.8 19.5 5.6 13.4 14.2 12.2Z"
          fill={`url(#${shineId})`}
          opacity="0.7"
        />
      </svg>
      {showText ? <span className="platinum-star-text">{text}</span> : null}
    </span>
  );
}
