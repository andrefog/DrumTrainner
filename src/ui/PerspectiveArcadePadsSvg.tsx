import { Fragment, memo, type MutableRefObject } from "react";
import type { PieceColors } from "../pieces/colors";
import { PIECES } from "../pieces/mapping";
import { shadeHex, type ArcadePadGeometry, type PadSvgRefs } from "../render/arcadePads";
import { getThemeById, type ThemeId } from "../theme/themes";
import type { PieceId } from "../types/score";

/**
 * Pure SVG intermediate layer rendering double-tier perspective-projected 3D arcade pads.
 * Supports dynamic piece colors, variable lane counts, pointer taps, and 60fps ref-based depression.
 */
export const PerspectiveArcadePadsSvg = memo(function PerspectiveArcadePadsSvg({
  width,
  height,
  geometries,
  colors,
  enabledPieces,
  theme,
  padRefsMap,
  onPadClick,
}: {
  width: number;
  height: number;
  geometries: readonly ArcadePadGeometry[];
  colors: PieceColors;
  enabledPieces: ReadonlySet<PieceId>;
  theme: ThemeId;
  padRefsMap: MutableRefObject<Partial<Record<PieceId, PadSvgRefs>>>;
  onPadClick?: (pieceId: PieceId) => void;
}) {
  if (width <= 0 || height <= 0 || geometries.length === 0) return null;
  const themeDef = getThemeById(theme);
  const isInfantil = themeDef.category === "kids";
  const isClaro = !isInfantil && themeDef.colorScheme === "light";
  const soft = themeDef.colorScheme === "light";

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="arcade-pads-svg"
      aria-label="Pads 3D da pista"
    >
      <defs>
        {geometries.map(({ pieceId }) => {
          const baseColor = colors[pieceId];
          const id = `ap-${pieceId}`;
          return (
            <Fragment key={pieceId}>
              {/* Soft outer bezel extruded side wall */}
              <linearGradient id={`${id}-bezel-wall`} x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor={shadeHex(baseColor, soft ? -0.14 : -0.58)} />
                <stop offset="50%" stopColor={shadeHex(baseColor, soft ? -0.01 : -0.4)} />
                <stop offset="100%" stopColor={shadeHex(baseColor, soft ? -0.16 : -0.58)} />
              </linearGradient>

              {/* Soft outer bezel top lip */}
              <linearGradient id={`${id}-bezel-top`} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={shadeHex(baseColor, soft ? 0.52 : -0.14)} />
                <stop offset="100%" stopColor={shadeHex(baseColor, soft ? 0.22 : -0.38)} />
              </linearGradient>

              {/* Tier 2 delicate extruded cap wall */}
              <linearGradient id={`${id}-cap-wall`} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={shadeHex(baseColor, soft ? 0.08 : -0.22)} />
                <stop offset="100%" stopColor={shadeHex(baseColor, soft ? -0.18 : -0.56)} />
              </linearGradient>

              {/* Tier 2 pearlescent beveled top rim */}
              <linearGradient id={`${id}-cap-rim`} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={shadeHex(baseColor, soft ? 0.72 : 0.42)} />
                <stop offset="100%" stopColor={shadeHex(baseColor, soft ? 0.28 : -0.12)} />
              </linearGradient>

              {/* Soft backlit cushion radial core */}
              <radialGradient id={`${id}-cap-face`} cx="50%" cy="46%" r="66%">
                <stop offset="0%" stopColor={shadeHex(baseColor, soft ? 0.86 : 0.78)} />
                <stop offset="46%" stopColor={shadeHex(baseColor, soft ? 0.48 : 0.26)} />
                <stop offset="86%" stopColor={shadeHex(baseColor, soft ? 0.22 : 0.02)} />
                <stop offset="100%" stopColor={shadeHex(baseColor, soft ? 0.06 : -0.14)} />
              </radialGradient>

              {/* Gentle hit flare sheen */}
              <radialGradient id={`${id}-flare`} cx="50%" cy="50%" r="55%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.82" />
                <stop offset="65%" stopColor={shadeHex(baseColor, 0.72)} stopOpacity="0.38" />
                <stop offset="100%" stopColor={baseColor} stopOpacity="0" />
              </radialGradient>
            </Fragment>
          );
        })}
      </defs>

      {geometries.map((g) => {
        const pid = g.pieceId;
        const baseColor = colors[pid];
        const muted = !enabledPieces.has(pid);
        const outlineStroke = soft ? shadeHex(baseColor, -0.26) : shadeHex(baseColor, 0.36);
        const recessFill = soft ? shadeHex(baseColor, -0.34) : "#05070E";
        const id = `ap-${pid}`;
        const label = PIECES[pid]?.label ?? pid;

        const ensureRefSlot = () => {
          if (!padRefsMap.current[pid]) {
            padRefsMap.current[pid] = { wall: null, topGroup: null, flare: null };
          }
          return padRefsMap.current[pid]!;
        };

        return (
          <g
            key={pid}
            opacity={muted ? 0.3 : 1}
            className="arcade-pad-hit"
            role="button"
            aria-label={`Tocar ${label}`}
            onPointerDown={(event) => {
              event.preventDefault();
              onPadClick?.(pid);
            }}
          >
            {/* 1. Soft ground contact shadow */}
            <path d={g.shadowPath} fill={isInfantil ? "rgba(38, 28, 86, 0.22)" : isClaro ? "rgba(15, 23, 42, 0.28)" : "rgba(0, 0, 0, 0.55)"} />

            {/* 2. Tier 1 — Outer Bezel Extruded Wall */}
            <path
              d={g.bezelWallPath}
              fill={`url(#${id}-bezel-wall)`}
              stroke={outlineStroke}
              strokeWidth={soft ? 0.95 : 0.9}
              strokeOpacity={soft ? 0.48 : 0.42}
              strokeLinejoin="round"
            />

            {/* 3. Tier 1 — Outer Bezel Top Lip */}
            <path
              d={g.bezelTopPath}
              fill={`url(#${id}-bezel-top)`}
              stroke={outlineStroke}
              strokeWidth={soft ? 0.85 : 0.8}
              strokeOpacity={soft ? 0.42 : 0.36}
              strokeLinejoin="round"
            />

            {/* 4. Inner Socket Recess Shadow */}
            <path d={g.recessPath} fill={recessFill} fillOpacity={soft ? 0.28 : 0.62} />

            {/* 5. Tier 2 — Inner Keycap Extruded Wall (animated smoothly on strike) */}
            <path
              ref={(el) => {
                ensureRefSlot().wall = el;
              }}
              d={g.capHullPath}
              fill={`url(#${id}-cap-wall)`}
              stroke={outlineStroke}
              strokeWidth={soft ? 1.1 : 0.95}
              strokeOpacity={soft ? 0.5 : 0.45}
              strokeLinejoin="round"
            />

            {/* 6. Tier 2 — Raised Top Cushion Group (translates downward on strike) */}
            <g
              ref={(el) => {
                ensureRefSlot().topGroup = el;
              }}
              transform="translate(0, 0)"
            >
              <path
                d={g.capRimPath}
                fill={`url(#${id}-cap-rim)`}
                stroke={outlineStroke}
                strokeWidth={soft ? 0.95 : 0.85}
                strokeOpacity={soft ? 0.46 : 0.4}
                strokeLinejoin="round"
              />
              <path d={g.capFacePath} fill={`url(#${id}-cap-face)`} />
              <path d={g.capGlossPath} fill="#FFFFFF" fillOpacity={soft ? 0.52 : 0.28} />
              {/* Soft strike illumination flare */}
              <path
                ref={(el) => {
                  ensureRefSlot().flare = el;
                }}
                d={g.capRimPath}
                fill={`url(#${id}-flare)`}
                opacity={0}
              />
            </g>
          </g>
        );
      })}
    </svg>
  );
});
