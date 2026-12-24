import type { DecorProps } from "../types";

export default function HalloweenDecor({ subtle, still }: DecorProps) {
  return (
    <div className={`festive festive-halloween${subtle ? " is-subtle" : ""}${still ? " is-still" : ""}`} data-festivity="halloween" aria-hidden="true">
      {subtle ? null : (
        <svg className="festive-bats" viewBox="0 0 240 80">
          <path d="M20 40 Q32 16 44 40 Q32 32 20 40 Z M70 28 Q84 8 98 28 Q84 20 70 28 Z M150 46 Q166 18 182 46 Q166 34 150 46 Z" fill="#2a1b3d" />
        </svg>
      )}
      <svg className="festive-ornament" viewBox="0 0 72 72">
        <path d="M36 58 C16 58 12 40 22 32 C18 20 36 14 36 14 C36 14 54 20 50 32 C60 40 56 58 36 58 Z" fill="#ef6c00" />
        <path d="M28 34 h6 v8 h-6 z M38 34 h6 v8 h-6 z" fill="#2a1b3d" />
        <path d="M30 48 Q36 54 42 48" fill="none" stroke="#2a1b3d" strokeWidth="2" />
      </svg>
    </div>
  );
}
