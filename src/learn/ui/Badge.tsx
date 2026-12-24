/** Medal for one achievement. Unknown badge ids still draw a star. */
export function Badge({ kind, earned }: { kind: string; earned: boolean }) {
  return (
    <svg className={`medal${earned ? " is-earned" : ""}`} data-badge={kind} viewBox="0 0 64 64" aria-hidden="true">
      <path className="medal-ribbon" d="M20 32 14 58 28 48 32 58 36 48 50 58 44 32" />
      <circle className="medal-face" cx="32" cy="28" r="22" />
      <g className="medal-icon">{icon(kind)}</g>
    </svg>
  );
}

function icon(kind: string) {
  switch (kind) {
    case "pulse":
      return dots([22, 28, 36, 42], 28, 3);
    case "eighths":
      return (
        <g>
          {dots([20, 26, 32, 38, 44], 24, 2)}
          {dots([23, 29, 35, 41], 33, 2)}
        </g>
      );
    case "rest":
      return <path d="M30 16 h4 v16 l8 4 v4 H26 v-4 l4-2 z" />;
    case "accent":
      return <path d="M32 14 l8 16 H24 z M24 36 h16 v4 H24 z" />;
    case "duo":
      return (
        <g>
          <circle cx="26" cy="28" r="8" />
          <circle cx="38" cy="28" r="8" />
        </g>
      );
    case "hat":
      return (
        <g>
          <ellipse cx="32" cy="24" rx="14" ry="5" />
          <ellipse cx="32" cy="32" rx="14" ry="5" />
        </g>
      );
    case "groove":
      return <path d="M16 30 q6 -10 12 0 t12 0 t12 0" />;
    case "fill":
      return (
        <g>
          <circle cx="24" cy="20" r="3.2" />
          <circle cx="32" cy="28" r="3.2" />
          <circle cx="40" cy="36" r="3.2" />
        </g>
      );
    case "crash":
      return <path d="M32 12 l3 10 10 2 -8 6 3 10 -8 -6 -8 6 3-10 -8-6 10-2 z" />;
    default:
      return <path d="M32 14 l3.2 7.2 7.8.8-5.8 5.2 1.6 7.6L32 31.2 25.2 34.8 26.8 27.2 21 22 l7.8-.8 z" />;
  }
}

function dots(xs: number[], y: number, r: number) {
  return (
    <g>
      {xs.map((x) => (
        <circle key={x} cx={x} cy={y} r={r} />
      ))}
    </g>
  );
}
