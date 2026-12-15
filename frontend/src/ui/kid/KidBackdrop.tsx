/** Sky, clouds, and a grass floor. It sits behind the app and never takes clicks. */
export function KidBackdrop({ quiet }: { quiet: boolean }) {
  return (
    <div className={`kid-backdrop${quiet ? " is-quiet" : ""}`} aria-hidden="true">
      <svg className="kid-clouds" viewBox="0 0 800 220">
        <Cloud x={80} y={70} />
        <Cloud x={280} y={40} />
        <Cloud x={520} y={86} />
        <Cloud x={700} y={48} />
      </svg>
      <svg className="kid-hill" viewBox="0 0 800 160" preserveAspectRatio="none">
        <path d="M0 70 Q120 20 240 64 T480 58 T800 40 V160 H0 Z" fill="var(--grass)" />
        <path d="M0 96 Q160 60 320 92 T640 80 T800 70 V160 H0 Z" fill="#146c36" />
        {quiet ? null : (
          <g className="kid-flowers">
            <Flower x={70} y={110} petal="#ff5a5a" />
            <Flower x={180} y={124} petal="#ffe14a" />
            <Flower x={310} y={108} petal="#ffffff" />
            <Flower x={460} y={120} petal="#4da3ff" />
            <Flower x={600} y={112} petal="#ff5a5a" />
            <Flower x={720} y={126} petal="#ffe14a" />
          </g>
        )}
      </svg>
    </div>
  );
}

function Cloud({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cx="0" cy="16" rx="34" ry="18" fill="#fff" />
      <ellipse cx="28" cy="12" rx="28" ry="16" fill="#fff" />
      <ellipse cx="52" cy="18" rx="22" ry="14" fill="#fff" />
    </g>
  );
}

function Flower({ x, y, petal }: { x: number; y: number; petal: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle cx="0" cy="-7" r="4" fill={petal} />
      <circle cx="6" cy="0" r="4" fill={petal} />
      <circle cx="0" cy="7" r="4" fill={petal} />
      <circle cx="-6" cy="0" r="4" fill={petal} />
      <circle cx="0" cy="0" r="3" fill="#ffe14a" />
    </g>
  );
}
