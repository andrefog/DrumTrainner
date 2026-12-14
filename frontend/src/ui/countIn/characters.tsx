import type { CountCharacterId } from "./cast";

/**
 * Sticks are drawn raised and apart, pivoting at the hands.
 * `--stick` (0–1) clicks the tips together above the head.
 * `--bang` (0–1) tosses the metalhead's hair.
 */
export function CountCharacter({ id }: { id: CountCharacterId }) {
  if (id === "hedgehog") return <Hedgehog />;
  return <Metalhead />;
}

function Sticks() {
  return (
    <g className="count-sticks">
      <g className="count-stick count-stick-l">
        <line x1="46" y1="214" x2="86" y2="16" />
        <circle cx="88" cy="12" r="10" />
      </g>
      <g className="count-stick count-stick-r">
        <line x1="194" y1="214" x2="154" y2="16" />
        <circle cx="152" cy="12" r="10" />
      </g>
      </g>
  );
}

function Hedgehog() {
  return (
    <svg className="count-cast count-hedgehog" viewBox="0 0 240 280" role="img" aria-label="Ouriço com baquetas">
      <ellipse className="count-ground" cx="120" cy="262" rx="54" ry="8" />
      <g className="count-spines">
        <path d="M100 156 L74 124 L108 160 Z" />
        <path d="M140 156 L166 124 L132 160 Z" />
        <path d="M82 172 L52 150 L92 180 Z" />
        <path d="M158 172 L188 150 L148 180 Z" />
      </g>
      <ellipse className="count-body" cx="120" cy="188" rx="58" ry="52" />
      <ellipse className="count-belly" cx="120" cy="204" rx="34" ry="30" />
      <ellipse className="count-snout" cx="120" cy="176" rx="22" ry="16" />
      <circle className="count-eye" cx="104" cy="168" r="9" />
      <circle className="count-eye" cx="136" cy="168" r="9" />
      <circle className="count-pupil" cx="106" cy="170" r="4" />
      <circle className="count-pupil" cx="138" cy="170" r="4" />
      <ellipse className="count-nose" cx="120" cy="182" rx="7" ry="5" />
      <path className="count-smile" d="M108 192 Q120 204 132 192" />
      <ellipse className="count-cheek" cx="88" cy="184" rx="8" ry="5" />
      <ellipse className="count-cheek" cx="152" cy="184" rx="8" ry="5" />
      <Sticks />
    </svg>
  );
}

function Metalhead() {
  return (
    <svg className="count-cast count-metal" viewBox="0 0 240 280" role="img" aria-label="Metalhead com baquetas">
      <ellipse className="count-ground" cx="120" cy="262" rx="54" ry="8" />
      <g className="count-hair">
        <path d="M74 160 C40 178 36 236 64 258 C78 220 80 188 98 168 Z" />
        <path d="M166 160 C200 178 204 236 176 258 C162 220 160 188 142 168 Z" />
      </g>
      <ellipse className="count-face" cx="120" cy="176" rx="46" ry="50" />
      <path className="count-bangs" d="M86 158 C98 128 112 122 120 124 C128 122 142 128 154 158 C140 146 128 142 120 142 C112 142 100 146 86 158 Z" />
      <path className="count-brow" d="M92 162 L112 156" />
      <path className="count-brow" d="M148 162 L128 156" />
      <ellipse className="count-eye" cx="104" cy="174" rx="10" ry="8" />
      <ellipse className="count-eye" cx="136" cy="174" rx="10" ry="8" />
      <circle className="count-pupil" cx="106" cy="175" r="3.6" />
      <circle className="count-pupil" cx="138" cy="175" r="3.6" />
      <path className="count-smile" d="M106 198 Q120 210 134 198" />
      <path className="count-goatee" d="M114 206 L120 228 L126 206 Z" />
      <Sticks />
    </svg>
  );
}
