import type { DecorProps } from "../types";

export default function NatalDecor({ subtle, still }: DecorProps) {
  return (
    <div className={`festive festive-natal${subtle ? " is-subtle" : ""}${still ? " is-still" : ""}`} data-festivity="natal" aria-hidden="true">
      {subtle ? null : (
        <>
          <div className="festive-snow" />
          <svg className="festive-lights" viewBox="0 0 360 36">
            <path d="M4 8 Q40 28 80 8 T160 8 T240 8 T320 8 T356 10" fill="none" stroke="#f6e7c1" strokeWidth="2" />
            {([40, 100, 160, 220, 280, 330] as const).map((x, i) => (
              <circle key={x} cx={x} cy={i % 2 === 0 ? 22 : 16} r="6" className={`bulb bulb-${i % 3}`} />
            ))}
          </svg>
        </>
      )}
      <svg className="festive-ornament" viewBox="0 0 72 72">
        <path d="M36 8 L58 40 H14 Z" fill="#c62828" />
        <rect x="18" y="38" width="36" height="8" rx="4" fill="#fff" />
        <circle cx="36" cy="14" r="6" fill="#fff" />
        <circle cx="22" cy="58" r="6" fill="#f6c445" />
        <circle cx="50" cy="56" r="5" fill="#2e7d32" />
      </svg>
    </div>
  );
}
