import type { MascotMood } from "./playerMachine";

/** Original drum character. Moods are CSS poses, not a copied mascot. */
export function Mascot({ mood, label }: { mood: MascotMood; label?: string }) {
  return (
    <svg className={`mascot is-${mood}`} data-mascot={mood} viewBox="0 0 128 128" role="img" aria-label={label ?? "Mascote"}>
      <g className="mascot-stick mascot-stick-l">
        <line x1="8" y1="88" x2="42" y2="74" />
        <circle cx="8" cy="90" r="5" />
      </g>
      <g className="mascot-stick mascot-stick-r">
        <line x1="120" y1="88" x2="86" y2="74" />
        <circle cx="120" cy="90" r="5" />
      </g>
      <rect className="mascot-shell" x="34" y="54" width="60" height="48" rx="18" />
      <ellipse className="mascot-head" cx="64" cy="56" rx="32" ry="13" />
      <ellipse className="mascot-rim" cx="64" cy="56" rx="32" ry="13" />
      <g className="mascot-eyes">
        <circle cx="52" cy="74" r="7" />
        <circle cx="76" cy="74" r="7" />
        <circle className="mascot-pupil" cx="54" cy="75" r="3" />
        <circle className="mascot-pupil" cx="78" cy="75" r="3" />
      </g>
      {mouth(mood)}
      {mood === "listen" ? (
        <g className="mascot-notes">
          <ellipse cx="104" cy="22" rx="6" ry="4" />
          <path d="M110 22 V8" />
          <ellipse cx="22" cy="18" rx="5" ry="3.5" />
          <path d="M27 18 V6" />
        </g>
      ) : null}
      {mood === "cheer" ? (
        <g className="mascot-spark">
          <path d="M18 62 l4 4 -4 4 -4 -4 z" />
          <path d="M108 66 l3.5 3.5 -3.5 3.5 -3.5 -3.5 z" />
          <path d="M64 18 l3 5 5 .5 -4 3.5 1.2 5 L64 29 l-5.2 3 1.2-5 -4-3.5 5-.5 z" />
        </g>
      ) : null}
    </svg>
  );
}

function mouth(mood: MascotMood) {
  if (mood === "cheer") return <path className="mascot-mouth" d="M48 90 Q64 108 80 90" />;
  if (mood === "encourage") return <path className="mascot-mouth" d="M52 94 Q64 100 76 94" />;
  if (mood === "listen") return <ellipse className="mascot-mouth" cx="64" cy="92" rx="6" ry="5" />;
  return <path className="mascot-mouth" d="M50 90 Q64 102 78 90" />;
}
