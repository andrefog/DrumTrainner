/** Corner illustrations for the Infantil theme. They sit off the highway and never take clicks. */
export function KidDecor() {
  return (
    <div className="kid-decor" aria-hidden="true">
      <Sun className="kid-sun" />
      <Cloud className="kid-cloud kid-cloud-a" />
      <Cloud className="kid-cloud kid-cloud-b" />
      <Hedge className="kid-hedge" />
      <Star className="kid-star kid-star-a" />
      <Star className="kid-star kid-star-b" />
      <Note className="kid-note kid-note-a" />
      <Note className="kid-note kid-note-b" />
    </div>
  );
}

function Sun({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 80 80">
      <g className="kid-spin">
        <path d="M40 6 L44 18 L36 18 Z M40 74 L36 62 L44 62 Z M6 40 L18 36 L18 44 Z M74 40 L62 44 L62 36 Z M16 16 L26 24 L20 28 Z M64 64 L54 56 L60 52 Z M64 16 L54 24 L60 28 Z M16 64 L26 56 L20 52 Z" />
      </g>
      <circle cx="40" cy="40" r="18" />
      <rect x="28" y="36" width="24" height="8" rx="3" />
      <circle cx="33" cy="40" r="2" />
      <circle cx="47" cy="40" r="2" />
      <path className="kid-smile" d="M32 48 Q40 54 48 48" />
    </svg>
  );
}

function Cloud({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 90 50">
      <ellipse cx="32" cy="30" rx="18" ry="12" />
      <ellipse cx="50" cy="26" rx="20" ry="14" />
      <ellipse cx="66" cy="32" rx="14" ry="10" />
    </svg>
  );
}

function Hedge({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 80 80">
      <path d="M40 18 L34 6 L42 16 Z M28 28 L12 18 L30 32 Z M52 28 L68 18 L50 32 Z" />
      <ellipse cx="40" cy="46" rx="22" ry="20" />
      <circle cx="32" cy="44" r="3" />
      <circle cx="48" cy="44" r="3" />
      <path d="M34 52 Q40 58 46 52" />
      <line x1="18" y1="20" x2="30" y2="36" />
      <line x1="62" y1="20" x2="50" y2="36" />
    </svg>
  );
}

function Star({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 40 40">
      <path d="M20 2 L24 14 L36 14 L26 22 L30 34 L20 26 L10 34 L14 22 L4 14 L16 14 Z" />
    </svg>
  );
}

function Note({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 36 48">
      <ellipse cx="12" cy="36" rx="10" ry="7" />
      <path d="M20 36 V8 L32 4 V14" />
    </svg>
  );
}
