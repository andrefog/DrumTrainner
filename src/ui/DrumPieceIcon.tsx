import type { CSSProperties } from "react";

/** Piece drawings. Only the shell or cymbal body uses `color`; the head, metal, shine, shadow, and outline stay fixed. */

export type DrumPieceId =
  | "kick"
  | "snare"
  | "hihat_closed"
  | "hihat_open"
  | "hihat_pedal"
  | "tom_high"
  | "tom_mid"
  | "tom_floor"
  | "ride"
  | "crash"
  | "splash"
  | "china"
  | "rimshot"
  | "cowbell"
  | "chimes"
  | "tambourine"
  | "woodblock"
  | "triangle"
  | "conga"
  | "clap";

export type DrumPieceCategory = "kit" | "cymbals" | "percussion";

export interface DrumPieceMeta {
  readonly id: DrumPieceId;
  readonly label: string;
  readonly category: DrumPieceCategory;
  readonly defaultColor: string;
}

export const DRUM_PIECE_CATALOG: Record<DrumPieceId, DrumPieceMeta> = {
  kick: { id: "kick", label: "Bumbo", category: "kit", defaultColor: "#F97316" },
  snare: { id: "snare", label: "Caixa", category: "kit", defaultColor: "#EF4444" },
  hihat_closed: { id: "hihat_closed", label: "Chimbal", category: "kit", defaultColor: "#EAB308" },
  hihat_open: { id: "hihat_open", label: "Chimbal aberto", category: "kit", defaultColor: "#EC4899" },
  hihat_pedal: { id: "hihat_pedal", label: "Pedal do chimbal", category: "kit", defaultColor: "#06B6D4" },
  tom_high: { id: "tom_high", label: "Tom 1", category: "kit", defaultColor: "#A855F7" },
  tom_mid: { id: "tom_mid", label: "Tom 2", category: "kit", defaultColor: "#3B82F6" },
  tom_floor: { id: "tom_floor", label: "Surdo", category: "kit", defaultColor: "#14B8A6" },
  ride: { id: "ride", label: "Ride", category: "kit", defaultColor: "#6366F1" },
  crash: { id: "crash", label: "Crash", category: "kit", defaultColor: "#22C55E" },
  splash: { id: "splash", label: "Splash", category: "cymbals", defaultColor: "#38BDF8" },
  china: { id: "china", label: "China", category: "cymbals", defaultColor: "#84CC16" },
  rimshot: { id: "rimshot", label: "Aro", category: "percussion", defaultColor: "#FB7185" },
  cowbell: { id: "cowbell", label: "Cowbell", category: "percussion", defaultColor: "#F59E0B" },
  chimes: { id: "chimes", label: "Cortina", category: "percussion", defaultColor: "#2DD4BF" },
  tambourine: { id: "tambourine", label: "Pandeiro", category: "percussion", defaultColor: "#F43F5E" },
  woodblock: { id: "woodblock", label: "Bloco sonoro", category: "percussion", defaultColor: "#D946EF" },
  triangle: { id: "triangle", label: "Triângulo", category: "percussion", defaultColor: "#60A5FA" },
  conga: { id: "conga", label: "Congas", category: "percussion", defaultColor: "#EA580C" },
  clap: { id: "clap", label: "Palmas", category: "percussion", defaultColor: "#FACC15" },
};

export interface DrumPieceIconProps {
  readonly piece: DrumPieceId;
  /** Any valid CSS color (hex, rgb, hsl) from user configuration */
  readonly color?: string;
  readonly size?: number | string;
  readonly className?: string;
  readonly style?: CSSProperties;
  /** Hide from assistive tech when a parent already names the piece. */
  readonly decorative?: boolean;
}

const OUTLINE = "#1B1929";
const HEAD_FILL = "#FAF4E6";
const HEAD_RING = "#DDD2BE";
const CHROME = "#CBD5E1";
const CHROME_DARK = "#94A3B8";
const WOOD = "#E2B279";
const SKIN = "#FBD2B4";
const SKIN_SHADE = "#E5AE8A";

export function DrumPieceIcon({
  piece,
  color,
  size = 64,
  className,
  style,
  decorative = false,
}: DrumPieceIconProps) {
  const meta = DRUM_PIECE_CATALOG[piece];
  const resolvedColor = color ?? meta.defaultColor;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      fill="none"
      className={className}
      style={style}
      role={decorative ? undefined : "img"}
      aria-hidden={decorative ? true : undefined}
      aria-label={decorative ? undefined : meta.label}
    >
      {renderPieceGlyph(piece, resolvedColor)}
    </svg>
  );
}

function renderPieceGlyph(piece: DrumPieceId, color: string) {
  switch (piece) {
    case "kick":
      return <KickGlyph color={color} />;
    case "snare":
      return <SnareGlyph color={color} />;
    case "hihat_closed":
      return <HiHatGlyph color={color} isOpen={false} />;
    case "hihat_open":
      return <HiHatGlyph color={color} isOpen={true} />;
    case "hihat_pedal":
      return <HiHatGlyph color={color} isOpen={false} />;
    case "tom_high":
      return <RackTomGlyph color={color} rx={21} height={26} tiltDeg={-8} mountSide="right" />;
    case "tom_mid":
      return <RackTomGlyph color={color} rx={25} height={31} tiltDeg={6} mountSide="left" />;
    case "tom_floor":
      return <FloorTomGlyph color={color} />;
    case "ride":
      return <RideGlyph color={color} />;
    case "crash":
      return <CrashGlyph color={color} />;
    case "splash":
      return <SplashGlyph color={color} />;
    case "china":
      return <ChinaGlyph color={color} />;
    case "rimshot":
      return <RimshotGlyph color={color} />;
    case "cowbell":
      return <CowbellGlyph color={color} />;
    case "chimes":
      return <ChimesGlyph color={color} />;
    case "tambourine":
      return <TambourineGlyph color={color} />;
    case "woodblock":
      return <WoodblockGlyph color={color} />;
    case "triangle":
      return <TriangleGlyph color={color} />;
    case "conga":
      return <CongaGlyph color={color} />;
    case "clap":
      return <ClapGlyph color={color} />;
  }
}

/* -------------------------------------------------------------------------- */
/*  Reusable Building Blocks (keep all shading & highlights color-agnostic)   */
/* -------------------------------------------------------------------------- */

function DrumCylinder({
  cx,
  topY,
  rx,
  ry,
  height,
  color,
  lugCount = 3,
}: {
  cx: number;
  topY: number;
  rx: number;
  ry: number;
  height: number;
  color: string;
  lugCount?: number;
}) {
  const xL = cx - rx;
  const xR = cx + rx;
  const bottomY = topY + height;

  const lugPositions = Array.from({ length: lugCount }, (_, idx) => {
    const t = lugCount === 1 ? 0.5 : (idx + 0.5) / lugCount;
    const x = xL + rx * 2 * (0.14 + t * 0.72);
    const norm = (x - cx) / rx;
    const curveOffset = Math.sqrt(Math.max(0, 1 - norm * norm)) * ry;
    return { x, yTop: topY + curveOffset + 1, yBot: bottomY + curveOffset - 2 };
  });

  return (
    <g>
      {/* Dynamic shell */}
      <path
        d={`M ${xL} ${topY} L ${xL} ${bottomY} A ${rx} ${ry} 0 0 0 ${xR} ${bottomY} L ${xR} ${topY} Z`}
        fill={color}
      />

      {/* Bottom shadow overlay */}
      <path
        d={`M ${xL + 1} ${bottomY - 6} A ${rx} ${ry} 0 0 0 ${xR - 1} ${bottomY - 6} L ${xR - 1} ${bottomY} A ${rx} ${ry} 0 0 1 ${xL + 1} ${bottomY} Z`}
        fill="#000000"
        fillOpacity="0.22"
      />

      {/* Right side cylindrical depth shade */}
      <path
        d={`M ${cx + rx * 0.45} ${topY + ry * 0.7} L ${cx + rx * 0.45} ${bottomY + ry * 0.75} A ${rx} ${ry} 0 0 0 ${xR} ${bottomY} L ${xR} ${topY} Z`}
        fill="#000000"
        fillOpacity="0.14"
      />

      {/* Left vertical glossy highlight */}
      <rect
        x={xL + rx * 0.24}
        y={topY + ry + 1}
        width={rx * 0.26}
        height={Math.max(6, height - ry - 3)}
        rx="4"
        fill="#FFFFFF"
        fillOpacity="0.3"
      />

      {/* Bottom chrome hoop */}
      <path
        d={`M ${xL} ${bottomY - 2} A ${rx} ${ry} 0 0 0 ${xR} ${bottomY - 2}`}
        stroke={CHROME}
        strokeWidth="4"
        strokeLinecap="round"
      />

      {/* Shell outline */}
      <path
        d={`M ${xL} ${topY} L ${xL} ${bottomY} A ${rx} ${ry} 0 0 0 ${xR} ${bottomY} L ${xR} ${topY}`}
        stroke={OUTLINE}
        strokeWidth="3"
        strokeLinejoin="round"
      />

      {/* Tension rods & lugs */}
      {lugPositions.map((lug, index) => (
        <g key={index}>
          <line
            x1={lug.x}
            y1={lug.yTop}
            x2={lug.x}
            y2={lug.yBot}
            stroke={OUTLINE}
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <line
            x1={lug.x}
            y1={lug.yTop}
            x2={lug.x}
            y2={lug.yBot}
            stroke={CHROME}
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <rect
            x={lug.x - 2.6}
            y={(lug.yTop + lug.yBot) / 2 - 3.5}
            width="5.2"
            height="7"
            rx="2"
            fill={CHROME}
            stroke={OUTLINE}
            strokeWidth="1.8"
          />
        </g>
      ))}

      {/* Top chrome hoop & warm cream drumhead */}
      <ellipse cx={cx} cy={topY} rx={rx + 1.5} ry={ry + 1} fill={CHROME} stroke={OUTLINE} strokeWidth="3" />
      <ellipse cx={cx} cy={topY} rx={rx - 3.5} ry={Math.max(3, ry - 2.5)} fill={HEAD_FILL} stroke={OUTLINE} strokeWidth="2" />
      <ellipse cx={cx} cy={topY} rx={rx - 7.5} ry={Math.max(2, ry - 4.5)} stroke={HEAD_RING} strokeWidth="1.5" />
    </g>
  );
}

function CymbalDisc({
  cx,
  cy,
  rx,
  ry,
  color,
  bellWidth = 14,
  bellHeight = 7,
}: {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  color: string;
  bellWidth?: number;
  bellHeight?: number;
}) {
  return (
    <g>
      {/* Dynamic cymbal body */}
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={color} />

      {/* Lower metallic shade */}
      <path
        d={`M ${cx - rx + 4} ${cy + 2} Q ${cx} ${cy + ry + 3} ${cx + rx - 4} ${cy + 2} Q ${cx} ${cy + ry * 0.45} ${cx - rx + 4} ${cy + 2} Z`}
        fill="#000000"
        fillOpacity="0.22"
      />

      {/* Specular shine wedge */}
      <path
        d={`M ${cx - rx * 0.65} ${cy - ry * 0.45} Q ${cx - rx * 0.25} ${cy - ry * 0.85} ${cx - rx * 0.05} ${cy - ry * 0.35} L ${cx - rx * 0.35} ${cy + ry * 0.35} Z`}
        fill="#FFFFFF"
        fillOpacity="0.38"
      />

      {/* Lathe ring detail */}
      <ellipse
        cx={cx}
        cy={cy}
        rx={rx * 0.68}
        ry={ry * 0.62}
        stroke="#FFFFFF"
        strokeOpacity="0.28"
        strokeWidth="1.5"
      />

      {/* Outer contour */}
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} stroke={OUTLINE} strokeWidth="3" />

      {/* Center bell. A zero bell (closed hi-hat bottom) stays a plain disc. */}
      {bellWidth > 0 ? (
        <>
          <path
            d={`M ${cx - bellWidth / 2} ${cy - 0.5} Q ${cx} ${cy - bellHeight * 2} ${cx + bellWidth / 2} ${cy - 0.5} Z`}
            fill={color}
            stroke={OUTLINE}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <ellipse cx={cx - bellWidth * 0.14} cy={cy - bellHeight * 0.6} rx="2.5" ry="1.3" fill="#FFFFFF" fillOpacity="0.5" />
        </>
      ) : null}
    </g>
  );
}

function TripodStand({ x = 48, topY = 44, bottomY = 86 }: { x?: number; topY?: number; bottomY?: number }) {
  const hubY = bottomY - 17;
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      <line x1={x} y1={topY} x2={x} y2={hubY + 8} stroke={OUTLINE} strokeWidth="6.5" />
      <line x1={x} y1={topY} x2={x} y2={hubY + 8} stroke={CHROME} strokeWidth="2.8" />
      {/* Left & right tripod legs */}
      <path d={`M ${x} ${hubY} L ${x - 17} ${bottomY} M ${x} ${hubY} L ${x + 17} ${bottomY}`} stroke={OUTLINE} strokeWidth="6" />
      <path d={`M ${x} ${hubY} L ${x - 17} ${bottomY} M ${x} ${hubY} L ${x + 17} ${bottomY}`} stroke={CHROME} strokeWidth="2.4" />
      <rect x={x - 4.5} y={hubY - 4} width="9" height="8" rx="2.5" fill={CHROME_DARK} stroke={OUTLINE} strokeWidth="2.2" />
    </g>
  );
}

function Drumstick({
  x1,
  y1,
  x2,
  y2,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}) {
  return (
    <g strokeLinecap="round">
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={OUTLINE} strokeWidth="6.5" />
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={WOOD} strokeWidth="3.2" />
      <circle cx={x2} cy={y2} r="3" fill="#FFF3D4" stroke={OUTLINE} strokeWidth="1.8" />
    </g>
  );
}

/* -------------------------------------------------------------------------- */
/*  Individual Drum & Percussion Glyphs                                       */
/* -------------------------------------------------------------------------- */

function KickGlyph({ color }: { color: string }) {
  return (
    <g>
      {/* Kick spurs (legs) */}
      <path d="M 22 68 L 12 82 M 66 68 L 78 82" stroke={OUTLINE} strokeWidth="6" strokeLinecap="round" />
      <path d="M 22 68 L 12 82 M 66 68 L 78 82" stroke={CHROME} strokeWidth="2.5" strokeLinecap="round" />

      {/* Dynamic shell */}
      <path d="M 34 19 L 55 19 A 19 28 0 0 1 55 75 L 34 75 A 19 28 0 0 1 34 19 Z" fill={color} />

      {/* Cylindrical bottom shade & top gloss */}
      <path d="M 17 55 C 21 67 28 74 35 75 L 48 75 C 40 70 36 62 34 55 Z" fill="#000000" fillOpacity="0.24" />
      <path d="M 24 26 C 32 21 42 20 50 23 L 44 31 C 36 29 28 30 22 34 Z" fill="#FFFFFF" fillOpacity="0.34" />

      {/* Shell outline */}
      <path
        d="M 34 19 L 55 19 A 19 28 0 0 1 55 75 L 34 75 A 19 28 0 0 1 34 19 Z"
        stroke={OUTLINE}
        strokeWidth="3.2"
        strokeLinejoin="round"
      />

      {/* Shell lugs */}
      {[29, 47, 65].map((y) => (
        <rect key={y} x="23" y={y - 3} width="10" height="5.5" rx="2.5" fill={CHROME} stroke={OUTLINE} strokeWidth="2" />
      ))}

      {/* Front drumhead */}
      <ellipse cx="55" cy="47" rx="19" ry="28" fill={HEAD_FILL} stroke={OUTLINE} strokeWidth="3.2" />
      <ellipse cx="55" cy="47" rx="14" ry="21.5" stroke={HEAD_RING} strokeWidth="2.2" />

      {/* Kick pedal & beater */}
      <path d="M 46 84 L 68 84" stroke={OUTLINE} strokeWidth="6" strokeLinecap="round" />
      <path d="M 46 84 L 68 84" stroke={CHROME_DARK} strokeWidth="2.6" strokeLinecap="round" />
      <rect x="52" y="62" width="8" height="20" rx="3" fill={CHROME} stroke={OUTLINE} strokeWidth="2.4" />
      <circle cx="56" cy="54" r="5.5" fill="#F8FAFC" stroke={OUTLINE} strokeWidth="2.4" />
    </g>
  );
}

function SnareGlyph({ color }: { color: string }) {
  return (
    <g>
      <DrumCylinder cx={48} topY={42} rx={29} ry={11} height={26} color={color} lugCount={4} />
      {/* Crossed drumsticks ready to play */}
      <Drumstick x1={18} y1={16} x2={45} y2={39} />
      <Drumstick x1={78} y1={16} x2={51} y2={39} />
    </g>
  );
}

function HiHatGlyph({ color, isOpen }: { color: string; isOpen: boolean }) {
  return (
    <g>
      <TripodStand x={48} topY={14} bottomY={86} />
      {/* Bottom cymbal */}
      <CymbalDisc cx={48} cy={isOpen ? 48 : 42} rx={27} ry={8} color={color} bellWidth={0} bellHeight={0} />
      {/* Visible inner chrome rod when hi-hat is open */}
      {isOpen ? (
        <>
          <line x1="48" y1="32" x2="48" y2="48" stroke={OUTLINE} strokeWidth="5" />
          <line x1="48" y1="32" x2="48" y2="48" stroke={CHROME} strokeWidth="2.2" />
        </>
      ) : null}
      {/* Top cymbal */}
      <CymbalDisc cx={48} cy={isOpen ? 31 : 37} rx={27} ry={8} color={color} bellWidth={13} bellHeight={6} />
      {/* Clutch on top */}
      <rect x="44" y={isOpen ? 16 : 22} width="8" height="7" rx="2" fill={CHROME_DARK} stroke={OUTLINE} strokeWidth="2.2" />
      {/* Open shimmer lines */}
      {isOpen ? (
        <g stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" strokeOpacity="0.9">
          <path d="M 79 27 Q 85 33 80 41" />
          <path d="M 17 27 Q 11 33 16 41" />
        </g>
      ) : null}
      {/* Standard open hi-hat "o" mark so Chimbal aberto is unmistakable at dock size. */}
      {isOpen ? (
        <circle cx="78" cy="16" r="7" fill="#FFFFFF" stroke={OUTLINE} strokeWidth="2.4" />
      ) : null}
      {isOpen ? (
        <circle cx="78" cy="16" r="3.4" fill="none" stroke={OUTLINE} strokeWidth="2.2" />
      ) : null}
    </g>
  );
}

function RackTomGlyph({
  color,
  rx,
  height,
  tiltDeg,
  mountSide,
}: {
  color: string;
  rx: number;
  height: number;
  tiltDeg: number;
  mountSide: "left" | "right";
}) {
  const mountX = mountSide === "right" ? 48 + rx - 2 : 48 - rx + 2;
  const armEndX = mountSide === "right" ? 84 : 12;

  return (
    <g>
      {/* Tom mounting L-arm */}
      <path
        d={`M ${mountX} 54 L ${armEndX} 54 L ${armEndX} 80`}
        stroke={OUTLINE}
        strokeWidth="6.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={`M ${mountX} 54 L ${armEndX} 54 L ${armEndX} 80`}
        stroke={CHROME}
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <g transform={`rotate(${tiltDeg} 48 48)`}>
        <DrumCylinder cx={48} topY={32} rx={rx} ry={10} height={height} color={color} lugCount={3} />
      </g>
    </g>
  );
}

function FloorTomGlyph({ color }: { color: string }) {
  return (
    <g>
      {/* 3 floor tom legs with rubber feet */}
      <path
        d="M 24 52 L 18 84 M 72 52 L 78 84 M 48 64 L 48 86"
        stroke={OUTLINE}
        strokeWidth="6"
        strokeLinecap="round"
      />
      <path
        d="M 24 52 L 18 84 M 72 52 L 78 84 M 48 64 L 48 86"
        stroke={CHROME}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <DrumCylinder cx={48} topY={25} rx={25} ry={10} height={41} color={color} lugCount={3} />
    </g>
  );
}

function RideGlyph({ color }: { color: string }) {
  return (
    <g>
      <TripodStand x={40} topY={44} bottomY={86} />
      <g transform="rotate(-14 48 42)">
        <CymbalDisc cx={48} cy={42} rx={34} ry={11.5} color={color} bellWidth={17} bellHeight={8} />
        <circle cx="48" cy="34" r="2.6" fill={CHROME_DARK} stroke={OUTLINE} strokeWidth="1.8" />
      </g>
      {/* Drumstick tapping the ride */}
      <Drumstick x1={84} y1={16} x2={58} y2={35} />
    </g>
  );
}

function CrashGlyph({ color }: { color: string }) {
  return (
    <g>
      <TripodStand x={48} topY={46} bottomY={86} />
      <g transform="rotate(14 48 44)">
        <CymbalDisc cx={48} cy={44} rx={32} ry={10.5} color={color} bellWidth={14} bellHeight={6.5} />
        <circle cx="48" cy="38" r="2.4" fill={CHROME_DARK} stroke={OUTLINE} strokeWidth="1.8" />
      </g>
      {/* Impact burst stars */}
      <path
        d="M 26 24 L 22 14 M 36 18 L 36 10 M 64 22 L 72 14 M 74 30 L 82 26"
        stroke="#FFE066"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M 52 10 L 54.5 16 L 61 17 L 56 21 L 57.5 27 L 52 24 L 46.5 27 L 48 21 L 43 17 L 49.5 16 Z"
        fill="#FFE066"
        stroke={OUTLINE}
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </g>
  );
}

function SplashGlyph({ color }: { color: string }) {
  return (
    <g>
      {/* Slim boom arm */}
      <path d="M 32 86 L 44 48 L 54 38" stroke={OUTLINE} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M 32 86 L 44 48 L 54 38" stroke={CHROME} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <g transform="rotate(-10 52 38)">
        <CymbalDisc cx={52} cy={38} rx={22} ry={7.5} color={color} bellWidth={10} bellHeight={5} />
      </g>
      {/* Bright splash drops */}
      <circle cx="24" cy="24" r="3.2" fill="#E0F2FE" stroke={OUTLINE} strokeWidth="1.8" />
      <circle cx="76" cy="20" r="2.6" fill="#E0F2FE" stroke={OUTLINE} strokeWidth="1.8" />
      <path d="M 70 12 L 72 17 L 77 18 L 72 20 L 70 25 L 68 20 L 63 18 L 68 17 Z" fill="#FFFFFF" />
    </g>
  );
}

function ChinaGlyph({ color }: { color: string }) {
  return (
    <g>
      <TripodStand x={48} topY={48} bottomY={86} />
      <g transform="rotate(-10 48 44)">
        {/* Flared upturned outer rim characteristic of a China cymbal */}
        <path
          d="M 13 38 Q 25 56 48 56 Q 71 56 83 38 Q 70 44 48 44 Q 26 44 13 38 Z"
          fill={color}
          stroke={OUTLINE}
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <path
          d="M 22 43 Q 48 34 74 43 Q 48 51 22 43 Z"
          fill={color}
          stroke={OUTLINE}
          strokeWidth="2.6"
        />
        <path
          d="M 22 43 Q 48 50 74 43 Q 48 47 22 43 Z"
          fill="#000000"
          fillOpacity="0.22"
        />
        {/* Squared flat-top bell */}
        <path
          d="M 40 42 L 42 33 L 54 33 L 56 42 Z"
          fill={color}
          stroke={OUTLINE}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <line x1="44" y1="36" x2="52" y2="36" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="2" strokeLinecap="round" />
      </g>
    </g>
  );
}

function RimshotGlyph({ color }: { color: string }) {
  return (
    <g>
      {/* Top-down drum view */}
      <circle cx="48" cy="48" r="34" fill={color} stroke={OUTLINE} strokeWidth="3.2" />
      <circle cx="48" cy="48" r="29" fill={CHROME} stroke={OUTLINE} strokeWidth="2.5" />
      <circle cx="48" cy="48" r="25" fill={HEAD_FILL} stroke={OUTLINE} strokeWidth="2" />
      {/* Cross-stick resting on rim */}
      <Drumstick x1={18} y1={72} x2={68} y2={26} />
      {/* Click highlight right on the rim */}
      <path
        d="M 65 14 L 67 20 L 73 21 L 68 25 L 69 31 L 64 27 L 59 30 L 61 24 L 56 20 L 62 20 Z"
        fill="#FFE066"
        stroke={OUTLINE}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </g>
  );
}

function CowbellGlyph({ color }: { color: string }) {
  return (
    <g>
      {/* Mounting bracket at top-right */}
      <path d="M 64 26 L 78 18 L 78 36" stroke={OUTLINE} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M 64 26 L 78 18 L 78 36" stroke={CHROME} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="57" y="21" width="10" height="10" rx="2.5" fill={CHROME_DARK} stroke={OUTLINE} strokeWidth="2.2" />

      {/* Trapezoidal cowbell body */}
      <path d="M 20 58 L 54 24 L 68 38 L 44 78 Z" fill={color} />
      {/* Metallic shading & gloss */}
      <path d="M 34 68 L 62 34 L 68 38 L 44 78 Z" fill="#000000" fillOpacity="0.24" />
      <path d="M 28 54 L 52 30 L 56 34 L 33 59 Z" fill="#FFFFFF" fillOpacity="0.34" />
      <path
        d="M 20 58 L 54 24 L 68 38 L 44 78 Z"
        stroke={OUTLINE}
        strokeWidth="3.2"
        strokeLinejoin="round"
      />

      {/* Hollow mouth opening */}
      <ellipse
        cx="32"
        cy="68"
        rx="15"
        ry="7"
        transform="rotate(40 32 68)"
        fill="#1E1B2E"
        stroke={OUTLINE}
        strokeWidth="3"
      />
      <ellipse
        cx="31"
        cy="69"
        rx="10"
        ry="3.5"
        transform="rotate(40 31 69)"
        fill={color}
        fillOpacity="0.35"
      />

      {/* Sound ring lines */}
      <path d="M 16 32 Q 20 22 30 18 M 10 39 Q 14 27 25 22" stroke="#FFE066" strokeWidth="2.8" strokeLinecap="round" />
    </g>
  );
}

function ChimesGlyph({ color }: { color: string }) {
  const barHeights = [52, 47, 42, 37, 33, 29, 25, 21];

  return (
    <g>
      {/* Top wooden suspension bar */}
      <rect x="12" y="18" width="72" height="11" rx="4.5" fill={WOOD} stroke={OUTLINE} strokeWidth="3" />
      <rect x="16" y="21" width="64" height="3" rx="1.5" fill="#FFFFFF" fillOpacity="0.28" />
      {/* Center mount nut */}
      <circle cx="48" cy="14" r="4" fill={CHROME} stroke={OUTLINE} strokeWidth="2.4" />

      {/* Descending row of metallic chime tubes */}
      {barHeights.map((barHeight, idx) => {
        const x = 18 + idx * 8.4;
        return (
          <g key={idx}>
            <line x1={x + 2.5} y1="29" x2={x + 2.5} y2="33" stroke={OUTLINE} strokeWidth="1.8" />
            <rect
              x={x}
              y={33}
              width="5.2"
              height={barHeight}
              rx="2.6"
              fill={color}
              stroke={OUTLINE}
              strokeWidth="2.2"
            />
            <line
              x1={x + 1.8}
              y1={36}
              x2={x + 1.8}
              y2={33 + barHeight - 4}
              stroke="#FFFFFF"
              strokeOpacity="0.55"
              strokeWidth="1.3"
              strokeLinecap="round"
            />
          </g>
        );
      })}

      {/* Shimmering star sparkle */}
      <path
        d="M 73 66 L 75.5 72 L 82 74 L 75.5 76 L 73 82 L 70.5 76 L 64 74 L 70.5 72 Z"
        fill="#FFE066"
        stroke={OUTLINE}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </g>
  );
}

function TambourineGlyph({ color }: { color: string }) {
  const jingleAngles = [20, 75, 130, 185, 240, 295];

  return (
    <g>
      {/* Outer colored shell rim */}
      <circle cx="48" cy="48" r="33" fill={color} stroke={OUTLINE} strokeWidth="3.2" />
      <circle cx="48" cy="48" r="24" fill={HEAD_FILL} stroke={OUTLINE} strokeWidth="2.8" />
      <circle cx="48" cy="48" r="19" stroke={HEAD_RING} strokeWidth="1.8" />

      {/* Silver jingles (platinelas) around the frame */}
      {jingleAngles.map((deg) => {
        const rad = (deg * Math.PI) / 180;
        const cx = 48 + Math.cos(rad) * 28.5;
        const cy = 48 + Math.sin(rad) * 28.5;
        return (
          <g key={deg} transform={`rotate(${deg + 90} ${cx} ${cy})`}>
            <rect x={cx - 5.5} y={cy - 3.2} width="11" height="6.4" rx="2.5" fill={CHROME} stroke={OUTLINE} strokeWidth="2" />
            <line x1={cx - 3.5} y1={cy} x2={cx + 3.5} y2={cy} stroke={OUTLINE} strokeWidth="1.4" />
          </g>
        );
      })}
    </g>
  );
}

function WoodblockGlyph({ color }: { color: string }) {
  return (
    <g>
      {/* Mounting bracket */}
      <path d="M 66 44 L 82 44 L 82 70" stroke={OUTLINE} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M 66 44 L 82 44 L 82 70" stroke={CHROME} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />

      {/* Jam block / woodblock body */}
      <g transform="rotate(-10 44 54)">
        <rect x="16" y="38" width="54" height="32" rx="7" fill={color} />
        <path d="M 16 58 L 70 58 L 70 63 Q 70 70 63 70 L 23 70 Q 16 70 16 63 Z" fill="#000000" fillOpacity="0.22" />
        <rect x="22" y="42" width="40" height="5" rx="2.5" fill="#FFFFFF" fillOpacity="0.34" />
        <rect x="16" y="38" width="54" height="32" rx="7" stroke={OUTLINE} strokeWidth="3.2" />
        {/* Resonating horizontal slit */}
        <rect x="24" y="54" width="38" height="7" rx="3.5" fill="#1E1B2E" stroke={OUTLINE} strokeWidth="2" />
      </g>

      {/* Drumstick striking the block */}
      <Drumstick x1={18} y1={14} x2={44} y2={38} />
    </g>
  );
}

function TriangleGlyph({ color }: { color: string }) {
  return (
    <g>
      {/* Colored holding ribbon at top */}
      <path d="M 44 10 Q 48 4 52 10 L 50 24 L 46 24 Z" fill={color} stroke={OUTLINE} strokeWidth="2.4" strokeLinejoin="round" />

      {/* Metallic triangle with classic open corner at bottom-right */}
      <path
        d="M 68 74 L 22 74 Q 17 74 20 69 L 45 23 Q 48 18 51 23 L 75 66"
        stroke={OUTLINE}
        strokeWidth="8.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M 68 74 L 22 74 Q 17 74 20 69 L 45 23 Q 48 18 51 23 L 75 66"
        stroke={CHROME}
        strokeWidth="3.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Steel beater */}
      <line x1="60" y1="54" x2="84" y2="30" stroke={OUTLINE} strokeWidth="6" strokeLinecap="round" />
      <line x1="60" y1="54" x2="84" y2="30" stroke="#E2E8F0" strokeWidth="2.4" strokeLinecap="round" />
      <line x1="76" y1="38" x2="84" y2="30" stroke={color} strokeWidth="4.2" strokeLinecap="round" />

      {/* Acoustic sparkle in dynamic color */}
      <path
        d="M 24 22 L 26.5 27.5 L 32 29 L 26.5 31 L 24 37 L 21.5 31 L 16 29 L 21.5 27.5 Z"
        fill={color}
        stroke={OUTLINE}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </g>
  );
}

function CongaGlyph({ color }: { color: string }) {
  return (
    <g>
      {/* Back taller conga */}
      <g>
        <path d="M 20 26 C 14 44 16 64 24 82 L 46 82 C 52 64 54 44 48 26 Z" fill={color} />
        <path d="M 38 28 C 44 44 44 64 38 82 L 46 82 C 52 64 54 44 48 26 Z" fill="#000000" fillOpacity="0.2" />
        <path d="M 23 34 C 20 48 21 62 25 74" stroke="#FFFFFF" strokeOpacity="0.32" strokeWidth="4" strokeLinecap="round" />
        <path d="M 20 26 C 14 44 16 64 24 82 L 46 82 C 52 64 54 44 48 26 Z" stroke={OUTLINE} strokeWidth="3" strokeLinejoin="round" />
        <path d="M 18 52 Q 34 56 50 52" stroke={CHROME} strokeWidth="3.5" />
        <ellipse cx="34" cy="26" rx="14.5" ry="6.5" fill={HEAD_FILL} stroke={OUTLINE} strokeWidth="2.8" />
      </g>

      {/* Front slightly shorter conga */}
      <g>
        <path d="M 48 34 C 42 50 44 68 52 84 L 72 84 C 78 68 80 50 74 34 Z" fill={color} />
        <path d="M 64 36 C 70 50 70 68 64 84 L 72 84 C 78 68 80 50 74 34 Z" fill="#000000" fillOpacity="0.22" />
        <path d="M 51 42 C 48 54 49 66 53 76" stroke="#FFFFFF" strokeOpacity="0.32" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M 48 34 C 42 50 44 68 52 84 L 72 84 C 78 68 80 50 74 34 Z" stroke={OUTLINE} strokeWidth="3" strokeLinejoin="round" />
        <path d="M 46 58 Q 61 62 76 58" stroke={CHROME} strokeWidth="3.5" />
        <ellipse cx="61" cy="34" rx="13.5" ry="6" fill={HEAD_FILL} stroke={OUTLINE} strokeWidth="2.8" />
      </g>
    </g>
  );
}

function ClapGlyph({ color }: { color: string }) {
  return (
    <g>
      {/* Dynamic clap burst rays */}
      <path
        d="M 48 10 L 48 20 M 26 16 L 33 24 M 70 16 L 63 24 M 16 34 L 25 38 M 80 34 L 71 38"
        stroke={color}
        strokeWidth="4.2"
        strokeLinecap="round"
      />
      {/* Back hand */}
      <path
        d="M 48 64 L 30 40 C 27 36 32 31 36 35 L 44 45 L 41 28 C 40 23 47 22 48 27 L 52 42 L 54 27 C 55 22 62 23 61 29 L 60 46 L 65 36 C 68 32 74 36 71 41 L 62 66 C 59 74 51 74 48 64 Z"
        fill={SKIN_SHADE}
        stroke={OUTLINE}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* Front hand */}
      <path
        d="M 38 78 L 22 54 C 19 49 25 45 28 49 L 36 59 L 32 39 C 31 34 38 33 39 38 L 44 53 L 45 36 C 46 31 53 32 52 38 L 52 54 L 58 43 C 61 39 67 43 64 48 L 54 76 C 50 84 42 84 38 78 Z"
        fill={SKIN}
        stroke={OUTLINE}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* Wrist cuff in dynamic color */}
      <rect x="35" y="75" width="22" height="9" rx="4" fill={color} stroke={OUTLINE} strokeWidth="2.8" />
    </g>
  );
}