import type { DecorProps } from "../types";

export default function CarnavalDecor({ subtle, still }: DecorProps) {
  return (
    <div className={`festive festive-carnaval${subtle ? " is-subtle" : ""}${still ? " is-still" : ""}`} data-festivity="carnaval" aria-hidden="true">
      {subtle ? null : (
        <svg className="festive-confetti" viewBox="0 0 240 64">
          <rect x="16" y="12" width="10" height="14" rx="2" fill="#2e7d32" transform="rotate(18 21 19)" />
          <rect x="70" y="28" width="10" height="14" rx="2" fill="#f6c445" transform="rotate(-20 75 35)" />
          <rect x="130" y="10" width="10" height="14" rx="2" fill="#1565c0" transform="rotate(12 135 17)" />
          <rect x="190" y="26" width="10" height="14" rx="2" fill="#c62828" transform="rotate(-14 195 33)" />
        </svg>
      )}
      <svg className="festive-ornament" viewBox="0 0 72 72">
        <path d="M8 28 Q36 8 64 28 L58 36 Q36 20 14 36 Z" fill="#6a1b9a" />
        <circle cx="24" cy="40" r="10" fill="#f6c445" />
        <circle cx="48" cy="40" r="10" fill="#2e7d32" />
        <circle cx="36" cy="48" r="8" fill="#1565c0" />
      </svg>
    </div>
  );
}
