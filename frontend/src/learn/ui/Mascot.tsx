import type { MascotMood } from "./playerMachine";

/** Original drum character. Moods are CSS poses: bounce, drum on its own head, a big cheer. */
export function Mascot({ mood, label }: { mood: MascotMood; label?: string }) {
  return (
    <svg className={`mascot is-${mood}`} data-mascot={mood} viewBox="0 0 128 140" role="img" aria-label={label ?? "Mascote"}>
      <g className="mascot-stick mascot-stick-l">
        <line x1="18" y1="28" x2="46" y2="58" />
        <circle cx="16" cy="24" r="6" />
      </g>
      <g className="mascot-stick mascot-stick-r">
        <line x1="110" y1="28" x2="82" y2="58" />
        <circle cx="112" cy="24" r="6" />
      </g>
      <ellipse className="mascot-shadow" cx="64" cy="128" rx="28" ry="6" />
      <g className="mascot-body">
        <rect className="mascot-shell" x="30" y="62" width="68" height="52" rx="22" />
        <ellipse className="mascot-belly" cx="64" cy="92" rx="22" ry="16" />
        <ellipse className="mascot-head" cx="64" cy="64" rx="36" ry="16" />
        <ellipse className="mascot-shine" cx="52" cy="60" rx="10" ry="4" />
        <ellipse className="mascot-rim" cx="64" cy="64" rx="36" ry="16" />
        <g className="mascot-eyes">
          <ellipse cx="50" cy="84" rx="8" ry="9" />
          <ellipse cx="78" cy="84" rx="8" ry="9" />
          <circle className="mascot-pupil" cx="52" cy="86" r="3.4" />
          <circle className="mascot-pupil" cx="80" cy="86" r="3.4" />
          <circle className="mascot-glint" cx="54" cy="84" r="1.3" />
          <circle className="mascot-glint" cx="82" cy="84" r="1.3" />
        </g>
        <ellipse className="mascot-cheek" cx="38" cy="96" rx="6" ry="3.5" />
        <ellipse className="mascot-cheek" cx="90" cy="96" rx="6" ry="3.5" />
        {mouth(mood)}
      </g>
      {mood === "listen" ? (
        <g className="mascot-notes">
          <ellipse cx="108" cy="18" rx="7" ry="4.5" />
          <path d="M115 18 V4" />
          <ellipse cx="20" cy="16" rx="6" ry="4" />
          <path d="M26 16 V4" />
        </g>
      ) : null}
      {mood === "cheer" ? (
        <g className="mascot-spark">
          <path d="M14 70 l6 6 -6 6 -6 -6 z" />
          <path d="M114 74 l5 5 -5 5 -5 -5 z" />
          <path d="M64 8 l4 7 7 .6 -5.4 4.6 1.6 7 L64 22 l-7.2 5.2 1.6-7 -5.4-4.6 7-.6 z" />
          <circle cx="24" cy="48" r="3" />
          <circle cx="104" cy="46" r="3" />
        </g>
      ) : null}
    </svg>
  );
}

function mouth(mood: MascotMood) {
  if (mood === "cheer") return <path className="mascot-mouth" d="M46 100 Q64 122 82 100" />;
  if (mood === "encourage") return <path className="mascot-mouth" d="M50 104 Q64 112 78 104" />;
  if (mood === "listen") return <ellipse className="mascot-mouth" cx="64" cy="104" rx="7" ry="6" />;
  return <path className="mascot-mouth" d="M48 100 Q64 114 80 100" />;
}
