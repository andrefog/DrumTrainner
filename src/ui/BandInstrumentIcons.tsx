import type { CSSProperties } from "react";

export type IconTheme = "dark" | "infantil";

export type BandInstrumentId =
  | "drums"
  | "guitar"
  | "acoustic_guitar"
  | "bass"
  | "vocals"
  | "backing_vocals"
  | "keyboard"
  | "saxophone"
  | "violin"
  | "harmonica"
  | "trumpet"
  | "percussion"
  | "other";

export interface BandIconProps {
  readonly theme?: IconTheme;
  readonly size?: number | string;
  readonly color?: string;
  readonly className?: string;
  readonly style?: CSSProperties;
}

export interface BandInstrumentMeta {
  readonly id: BandInstrumentId;
  readonly label: string;
  readonly defaultColor: string;
}

export const BAND_INSTRUMENT_CATALOG: Record<BandInstrumentId, BandInstrumentMeta> = {
  drums: { id: "drums", label: "Bateria", defaultColor: "#F97316" },
  guitar: { id: "guitar", label: "Guitarra", defaultColor: "#EF4444" },
  acoustic_guitar: { id: "acoustic_guitar", label: "Violão", defaultColor: "#D97706" },
  bass: { id: "bass", label: "Baixo", defaultColor: "#3B82F6" },
  vocals: { id: "vocals", label: "Vocal", defaultColor: "#EC4899" },
  backing_vocals: { id: "backing_vocals", label: "Back Vocal", defaultColor: "#A855F7" },
  keyboard: { id: "keyboard", label: "Teclado", defaultColor: "#06B6D4" },
  saxophone: { id: "saxophone", label: "Saxofone", defaultColor: "#EAB308" },
  violin: { id: "violin", label: "Violino", defaultColor: "#EA580C" },
  harmonica: { id: "harmonica", label: "Harmônica", defaultColor: "#14B8A6" },
  trumpet: { id: "trumpet", label: "Trompete", defaultColor: "#F59E0B" },
  percussion: { id: "percussion", label: "Percussão", defaultColor: "#22C55E" },
  other: { id: "other", label: "Outros", defaultColor: "#8B5CF6" },
};

const OUTLINE_DARK = "#1E1B2E";

/**
 * Resolve nomes crus de trilhas (Demucs, MIDI ou XML) para o ID visual correspondente.
 */
export function resolveStemInstrument(rawName: string): BandInstrumentId {
  const normalized = rawName.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

  if (normalized.includes("drum") || normalized.includes("bateria") || normalized.includes("kit")) {
    return "drums";
  }
  if (normalized.includes("back") || normalized.includes("choir") || normalized.includes("coro") || normalized.includes("harmony")) {
    return "backing_vocals";
  }
  if (normalized.includes("vocal") || normalized.includes("voice") || normalized.includes("voz") || normalized.includes("lead")) {
    return "vocals";
  }
  if (normalized.includes("bass") || normalized.includes("baixo")) {
    return "bass";
  }
  if (normalized.includes("acoustic") || normalized.includes("violao")) {
    return "acoustic_guitar";
  }
  if (normalized.includes("guitar") || normalized.includes("guitarra")) {
    return "guitar";
  }
  if (normalized.includes("piano") || normalized.includes("key") || normalized.includes("teclado") || normalized.includes("synth")) {
    return "keyboard";
  }
  if (normalized.includes("sax")) {
    return "saxophone";
  }
  if (normalized.includes("violin") || normalized.includes("string") || normalized.includes("corda")) {
    return "violin";
  }
  if (normalized.includes("harmon") || normalized.includes("gaita")) {
    return "harmonica";
  }
  if (normalized.includes("trumpet") || normalized.includes("trompete") || normalized.includes("brass") || normalized.includes("horn")) {
    return "trumpet";
  }
  if (normalized.includes("perc") || normalized.includes("tambourine") || normalized.includes("pandeiro")) {
    return "percussion";
  }
  return "other";
}

export function BandInstrumentIcon({
  instrument,
  theme = "dark",
  size = 24,
  color,
  className,
  style,
}: BandIconProps & { readonly instrument: BandInstrumentId }) {
  switch (instrument) {
    case "drums":
      return <IconDrums theme={theme} size={size} color={color} className={className} style={style} />;
    case "guitar":
      return <IconGuitar theme={theme} size={size} color={color} className={className} style={style} />;
    case "acoustic_guitar":
      return <IconAcousticGuitar theme={theme} size={size} color={color} className={className} style={style} />;
    case "bass":
      return <IconBass theme={theme} size={size} color={color} className={className} style={style} />;
    case "vocals":
      return <IconVocals theme={theme} size={size} color={color} className={className} style={style} />;
    case "backing_vocals":
      return <IconBackingVocals theme={theme} size={size} color={color} className={className} style={style} />;
    case "keyboard":
      return <IconKeyboard theme={theme} size={size} color={color} className={className} style={style} />;
    case "saxophone":
      return <IconSaxophone theme={theme} size={size} color={color} className={className} style={style} />;
    case "violin":
      return <IconViolin theme={theme} size={size} color={color} className={className} style={style} />;
    case "harmonica":
      return <IconHarmonica theme={theme} size={size} color={color} className={className} style={style} />;
    case "trumpet":
      return <IconTrumpet theme={theme} size={size} color={color} className={className} style={style} />;
    case "percussion":
      return <IconPercussion theme={theme} size={size} color={color} className={className} style={style} />;
    case "other":
      return <IconOther theme={theme} size={size} color={color} className={className} style={style} />;
  }
}

/* -------------------------------------------------------------------------- */
/* 1. Bateria (Kit completo)                                                  */
/* -------------------------------------------------------------------------- */
export function IconDrums({ theme = "dark", size = 24, color, className, style }: BandIconProps) {
  const isInfantil = theme === "infantil";
  const accent = color ?? "#F97316";

  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} style={style}>
      {isInfantil ? (
        <g stroke={OUTLINE_DARK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {/* Estantes dos pratos */}
          <line x1="6.5" y1="9" x2="6.5" y2="26" stroke="#94A3B8" strokeWidth="2" />
          <line x1="25.5" y1="8" x2="25.5" y2="26" stroke="#94A3B8" strokeWidth="2" />
          {/* Prato Crash (dir) e Chimbal (esq) */}
          <ellipse cx="6.5" cy="10" rx="4.5" ry="1.8" fill="#FACC15" />
          <ellipse cx="25.5" cy="8.5" rx="5" ry="2" fill="#22C55E" transform="rotate(12 25.5 8.5)" />
          {/* Caixa (esq) e Surdo (dir) */}
          <rect x="4" y="16" width="7" height="5" rx="1.5" fill="#EF4444" />
          <ellipse cx="7.5" cy="16" rx="3.5" ry="1.2" fill="#FAF4E6" />
          <rect x="21" y="17" width="7" height="7" rx="1.5" fill="#14B8A6" />
          <ellipse cx="24.5" cy="17" rx="3.5" ry="1.2" fill="#FAF4E6" />
          {/* Bumbo central */}
          <circle cx="16" cy="21" r="6.8" fill={accent} />
          <circle cx="16" cy="21" r="4.8" fill="#FAF4E6" />
          <circle cx="16" cy="22.5" r="1.4" fill={OUTLINE_DARK} />
        </g>
      ) : (
        <g stroke={accent} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {/* Estantes */}
          <line x1="6.5" y1="10" x2="6.5" y2="26" />
          <line x1="25.5" y1="8.5" x2="25.5" y2="26" />
          {/* Pratos */}
          <ellipse cx="6.5" cy="10" rx="4.2" ry="1.5" fill={`${accent}25`} />
          <ellipse cx="25.5" cy="8.5" rx="4.8" ry="1.7" fill={`${accent}25`} transform="rotate(12 25.5 8.5)" />
          {/* Caixa & Surdo */}
          <rect x="4" y="16" width="6.5" height="4.5" rx="1" fill={`${accent}20`} />
          <rect x="21.5" y="17" width="6.5" height="6.5" rx="1" fill={`${accent}20`} />
          {/* Bumbo */}
          <circle cx="16" cy="21" r="6.5" fill={`${accent}22`} />
          <circle cx="16" cy="21" r="3.5" />
        </g>
      )}
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Guitarra Elétrica                                                       */
/* -------------------------------------------------------------------------- */
export function IconGuitar({ theme = "dark", size = 24, color, className, style }: BandIconProps) {
  const isInfantil = theme === "infantil";
  const accent = color ?? "#EF4444";

  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} style={style}>
      {isInfantil ? (
        <g stroke={OUTLINE_DARK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {/* Braço e Headstock */}
          <path d="M17 14 L25.5 5.5" stroke="#D97706" strokeWidth="3.4" />
          <path d="M17 14 L25.5 5.5" stroke={OUTLINE_DARK} strokeWidth="1.2" />
          <path d="M24.5 4.5 L27.5 3.5 L28.5 6.5 L26 7.5 Z" fill="#F59E0B" />
          {/* Corpo Double Cutaway */}
          <path
            d="M8.5 14.5 C6.5 16.5 4.5 19.5 6.5 23 C8.5 26.5 12.5 27.5 15.5 25 C17.5 23.2 17 21 19 19.5 C20.8 18 22 16 20 14 C18.5 12.5 17 14 15.5 12.5 C14 11 15.5 9.5 14 8 C12 6.2 10 8.2 9.5 10.5 C9 12.5 10 13 8.5 14.5 Z"
            fill={accent}
          />
          {/* Escudo branco e captadores */}
          <ellipse cx="12.5" cy="19.5" rx="3.8" ry="2.6" transform="rotate(-45 12.5 19.5)" fill="#FFFFFF" />
          <line x1="10" y1="22" x2="13.5" y2="18.5" stroke={OUTLINE_DARK} strokeWidth="1.8" />
        </g>
      ) : (
        <g stroke={accent} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M16.5 14.5 L25.5 5.5" />
          <path d="M24.5 4.5 L27.5 3.5 L28.5 6.5 L26 7.5 Z" fill={`${accent}25`} />
          <path
            d="M8.5 14.5 C6.5 16.5 4.5 19.5 6.5 23 C8.5 26.5 12.5 27.5 15.5 25 C17.5 23.2 17 21 19 19.5 C20.8 18 22 16 20 14 C18.5 12.5 17 14 15.5 12.5 C14 11 15.5 9.5 14 8 C12 6.2 10 8.2 9.5 10.5 C9 12.5 10 13 8.5 14.5 Z"
            fill={`${accent}22`}
          />
          <line x1="10.5" y1="21.5" x2="14" y2="18" />
        </g>
      )}
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Violão Acústico                                                         */
/* -------------------------------------------------------------------------- */
export function IconAcousticGuitar({ theme = "dark", size = 24, color, className, style }: BandIconProps) {
  const isInfantil = theme === "infantil";
  const accent = color ?? "#D97706";

  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} style={style}>
      {isInfantil ? (
        <g stroke={OUTLINE_DARK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="18" y1="14" x2="26" y2="6" stroke="#92400E" strokeWidth="3.2" />
          <rect x="24.5" y="3.5" width="4" height="3.2" rx="1" transform="rotate(-45 26.5 5)" fill="#78350F" />
          {/* Corpo em oito */}
          <path
            d="M11 11 C8.5 11.5 8 14 8.5 15.5 C6 16.5 4.5 19.5 6.5 23 C8.8 26.8 13.5 27.5 16.5 25 C19.5 22.5 19 19 17.5 17 C19 16 20 14 18.5 12 C17 10 14 10.5 11 11 Z"
            fill={accent}
          />
          {/* Boca e cavalete */}
          <circle cx="14.5" cy="17.5" r="2.2" fill={OUTLINE_DARK} />
          <line x1="9.5" y1="20.5" x2="12" y2="23" stroke={OUTLINE_DARK} strokeWidth="2" />
        </g>
      ) : (
        <g stroke={accent} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="18" y1="14" x2="26" y2="6" />
          <rect x="24.5" y="3.5" width="4" height="3" rx="0.8" transform="rotate(-45 26.5 5)" fill={`${accent}25`} />
          <path
            d="M11 11 C8.5 11.5 8 14 8.5 15.5 C6 16.5 4.5 19.5 6.5 23 C8.8 26.8 13.5 27.5 16.5 25 C19.5 22.5 19 19 17.5 17 C19 16 20 14 18.5 12 C17 10 14 10.5 11 11 Z"
            fill={`${accent}20`}
          />
          <circle cx="14.5" cy="17.5" r="2" />
        </g>
      )}
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Baixo Elétrico (Braço longo + 4 tarraxas)                               */
/* -------------------------------------------------------------------------- */
export function IconBass({ theme = "dark", size = 24, color, className, style }: BandIconProps) {
  const isInfantil = theme === "infantil";
  const accent = color ?? "#3B82F6";

  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} style={style}>
      {isInfantil ? (
        <g stroke={OUTLINE_DARK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {/* Braço mais comprido */}
          <line x1="15.5" y1="16.5" x2="26.5" y2="5.5" stroke="#E2B279" strokeWidth="3.2" />
          {/* Headstock com 4 tarraxas */}
          <path d="M25.5 4.5 L28.5 3.5 L29.2 6.2 L26.5 7.2 Z" fill={accent} />
          <circle cx="26.2" cy="3.2" r="0.9" fill="#CBD5E1" stroke="none" />
          <circle cx="27.8" cy="2.6" r="0.9" fill="#CBD5E1" stroke="none" />
          {/* Corpo assimétrico (Jazz/Precision) */}
          <path
            d="M7.5 15.5 C5 18 4.5 21.5 6.8 24.2 C9 26.8 13 27.2 15.8 24.5 C17.8 22.5 17 20.5 18.8 18.8 C20.5 17.2 21 15 19.2 13.5 C17.5 12 16 14 14.2 12.2 C12.5 10.5 14.5 8 12.5 7 C10.5 6 9 9 8.8 11.5 C8.6 13.5 9 14 7.5 15.5 Z"
            fill={accent}
          />
          {/* Dois captadores paralelos característicos do baixo */}
          <line x1="9.2" y1="21.2" x2="12.2" y2="18.2" stroke="#FFFFFF" strokeWidth="2" />
          <line x1="11.2" y1="23.2" x2="14.2" y2="20.2" stroke="#FFFFFF" strokeWidth="2" />
        </g>
      ) : (
        <g stroke={accent} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="15.5" y1="16.5" x2="26.5" y2="5.5" />
          <path d="M25.5 4.5 L28.5 3.5 L29.2 6.2 L26.5 7.2 Z" fill={`${accent}25`} />
          <path
            d="M7.5 15.5 C5 18 4.5 21.5 6.8 24.2 C9 26.8 13 27.2 15.8 24.5 C17.8 22.5 17 20.5 18.8 18.8 C20.5 17.2 21 15 19.2 13.5 C17.5 12 16 14 14.2 12.2 C12.5 10.5 14.5 8 12.5 7 C10.5 6 9 9 8.8 11.5 C8.6 13.5 9 14 7.5 15.5 Z"
            fill={`${accent}22`}
          />
          <line x1="9.5" y1="21.5" x2="12.5" y2="18.5" />
          <line x1="11.5" y1="23.5" x2="14.5" y2="20.5" />
        </g>
      )}
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. Vocal (Microfone Principal)                                              */
/* -------------------------------------------------------------------------- */
export function IconVocals({ theme = "dark", size = 24, color, className, style }: BandIconProps) {
  const isInfantil = theme === "infantil";
  const accent = color ?? "#EC4899";

  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} style={style}>
      {isInfantil ? (
        <g stroke={OUTLINE_DARK} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <g transform="rotate(35 16 16)">
            {/* Cabo do microfone */}
            <path d="M13.5 15 L18.5 15 L17.6 27.5 C17.5 28.5 14.5 28.5 14.4 27.5 Z" fill={accent} />
            {/* Globo metálico */}
            <circle cx="16" cy="10.5" r="5.5" fill="#CBD5E1" />
            <line x1="10.6" y1="10.5" x2="21.4" y2="10.5" stroke={OUTLINE_DARK} strokeWidth="2" />
            <circle cx="14.2" cy="8.5" r="1.2" fill="#FFFFFF" stroke="none" />
          </g>
          {/* Ondas sonoras / brilho */}
          <path d="M23 6 Q26 8 25 11" stroke="#FBBF24" strokeWidth="2.2" />
        </g>
      ) : (
        <g stroke={accent} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <g transform="rotate(35 16 16)">
            <path d="M13.8 15 L18.2 15 L17.5 27.5 H14.5 Z" fill={`${accent}22`} />
            <circle cx="16" cy="10.5" r="5.2" fill={`${accent}18`} />
            <line x1="11" y1="10.5" x2="21" y2="10.5" />
          </g>
        </g>
      )}
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. Back Vocal (Microfone duplo + harmonia)                                 */
/* -------------------------------------------------------------------------- */
export function IconBackingVocals({ theme = "dark", size = 24, color, className, style }: BandIconProps) {
  const isInfantil = theme === "infantil";
  const accent = color ?? "#A855F7";

  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} style={style}>
      {isInfantil ? (
        <g stroke={OUTLINE_DARK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {/* Microfone de trás (direita) */}
          <g transform="translate(5, -1) rotate(18 16 16)">
            <path d="M14 15.5 H18 L17.3 26.5 H14.7 Z" fill="#38BDF8" />
            <circle cx="16" cy="11.5" r="4.5" fill="#94A3B8" />
            <line x1="11.6" y1="11.5" x2="20.4" y2="11.5" />
          </g>
          {/* Microfone da frente (esquerda) */}
          <g transform="translate(-4, 1) rotate(-14 16 16)">
            <path d="M13.8 15.5 H18.2 L17.5 27 H14.5 Z" fill={accent} />
            <circle cx="16" cy="11.2" r="4.8" fill="#E2E8F0" />
            <line x1="11.3" y1="11.2" x2="20.7" y2="11.2" />
          </g>
          {/* Notinha de harmonia no topo */}
          <circle cx="16" cy="5.5" r="1.6" fill="#FBBF24" />
          <path d="M17.5 5.5 V2.5 L20 2" stroke="#FBBF24" strokeWidth="2" />
        </g>
      ) : (
        <g stroke={accent} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          {/* Mic 2 (fundo) */}
          <g transform="translate(5, -1) rotate(18 16 16)">
            <path d="M14.2 15.5 H17.8 L17.2 26 H14.8 Z" fill={`${accent}15`} />
            <circle cx="16" cy="11.5" r="4.2" fill={`${accent}15`} />
          </g>
          {/* Mic 1 (frente) */}
          <g transform="translate(-4, 1) rotate(-14 16 16)">
            <path d="M14 15.5 H18 L17.4 26.8 H14.6 Z" fill={`${accent}28`} />
            <circle cx="16" cy="11.2" r="4.5" fill={`${accent}25`} />
            <line x1="11.6" y1="11.2" x2="20.4" y2="11.2" />
          </g>
        </g>
      )}
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* 7. Teclado / Piano                                                         */
/* -------------------------------------------------------------------------- */
export function IconKeyboard({ theme = "dark", size = 24, color, className, style }: BandIconProps) {
  const isInfantil = theme === "infantil";
  const accent = color ?? "#06B6D4";

  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} style={style}>
      {isInfantil ? (
        <g stroke={OUTLINE_DARK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {/* Chassi colorido */}
          <rect x="3.5" y="7" width="25" height="18" rx="3.5" fill={accent} />
          {/* Painel superior */}
          <rect x="6.5" y="9.2" width="8" height="2.2" rx="1" fill="#FBBF24" stroke="none" />
          <circle cx="24" cy="10.3" r="1.1" fill="#EF4444" stroke="none" />
          {/* Teclas brancas */}
          <rect x="5.5" y="13" width="21" height="10" rx="1.5" fill="#FFFFFF" />
          <line x1="10.7" y1="13" x2="10.7" y2="23" strokeWidth="1.5" />
          <line x1="16" y1="13" x2="16" y2="23" strokeWidth="1.5" />
          <line x1="21.3" y1="13" x2="21.3" y2="23" strokeWidth="1.5" />
          {/* Teclas pretas */}
          <rect x="9.2" y="13" width="3" height="5.8" rx="0.8" fill={OUTLINE_DARK} />
          <rect x="14.5" y="13" width="3" height="5.8" rx="0.8" fill={OUTLINE_DARK} />
          <rect x="19.8" y="13" width="3" height="5.8" rx="0.8" fill={OUTLINE_DARK} />
        </g>
      ) : (
        <g stroke={accent} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3.5" y="7" width="25" height="18" rx="3" fill={`${accent}18`} />
          <line x1="4" y1="12.5" x2="28" y2="12.5" />
          <line x1="9.6" y1="12.5" x2="9.6" y2="24.5" strokeWidth="1.6" />
          <line x1="16" y1="12.5" x2="16" y2="24.5" strokeWidth="1.6" />
          <line x1="22.4" y1="12.5" x2="22.4" y2="24.5" strokeWidth="1.6" />
          <rect x="8.2" y="12.5" width="2.8" height="6.2" rx="0.6" fill={accent} />
          <rect x="14.6" y="12.5" width="2.8" height="6.2" rx="0.6" fill={accent} />
          <rect x="21" y="12.5" width="2.8" height="6.2" rx="0.6" fill={accent} />
        </g>
      )}
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* 8. Saxofone                                                                */
/* -------------------------------------------------------------------------- */
export function IconSaxophone({ theme = "dark", size = 24, color, className, style }: BandIconProps) {
  const isInfantil = theme === "infantil";
  const accent = color ?? "#EAB308";

  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} style={style}>
      {isInfantil ? (
        <g stroke={OUTLINE_DARK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {/* Boquilha preta */}
          <path d="M23.5 5.5 L26.5 4.5" stroke={OUTLINE_DARK} strokeWidth="2.8" />
          {/* Corpo dourado em J + campana */}
          <path
            d="M23.5 5.5 C20.5 5.5 19.5 7.5 19.5 10 L18.5 21.5 C18.2 25.5 14 27 11.2 24.5 C9.2 22.8 9.2 19.5 10.5 17.5 L7.5 15.8 C5.5 19.5 6 25 10.5 27.5 C15.2 30 21.5 27.2 22.2 21.5 L23.2 10.5 C23.4 8.8 24 8 25 7.5 Z"
            fill={accent}
          />
          {/* Borda da campana */}
          <ellipse cx="9" cy="16.6" rx="3.4" ry="1.6" transform="rotate(30 9 16.6)" fill="#FEF08A" />
          {/* Chaves peroladas */}
          <circle cx="20.8" cy="13.5" r="1" fill="#FFFFFF" stroke="none" />
          <circle cx="20.4" cy="16.5" r="1" fill="#FFFFFF" stroke="none" />
          <circle cx="20" cy="19.5" r="1" fill="#FFFFFF" stroke="none" />
        </g>
      ) : (
        <g stroke={accent} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M23.5 5.5 L26.5 4.5" />
          <path
            d="M23 6 C20.5 6 19.5 7.8 19.5 10.2 L18.5 21.5 C18.2 25.2 14.2 26.8 11.5 24.5 C9.5 22.8 9.5 19.8 10.8 17.8 L7.5 16 C5.5 19.8 6.2 25 10.5 27.5 C15.2 30 21.5 27.2 22.2 21.5 L23.2 10.2"
            fill={`${accent}22`}
          />
          <line x1="7" y1="15.5" x2="11.5" y2="18" />
        </g>
      )}
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* 9. Violino (com arco)                                                      */
/* -------------------------------------------------------------------------- */
export function IconViolin({ theme = "dark", size = 24, color, className, style }: BandIconProps) {
  const isInfantil = theme === "infantil";
  const accent = color ?? "#EA580C";

  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} style={style}>
      {isInfantil ? (
        <g stroke={OUTLINE_DARK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {/* Braço e voluta */}
          <line x1="18.5" y1="13.5" x2="26.5" y2="5.5" stroke="#78350F" strokeWidth="2.8" />
          <circle cx="27.2" cy="4.8" r="1.8" fill="#92400E" />
          {/* Corpo do violino */}
          <path
            d="M12.5 10.5 C10 10.5 9.5 13 10.5 14.5 C7.5 15 5 18 6.8 22 C8.5 25.8 13.5 27 16.5 24.5 C19 22.2 18.5 19 17.5 17.5 C19 16.8 20.5 15 19.2 12.8 C18 10.8 15 10.5 12.5 10.5 Z"
            fill={accent}
          />
          {/* Queixeira e cavalete */}
          <ellipse cx="8.5" cy="23.5" rx="2.4" ry="1.5" transform="rotate(-45 8.5 23.5)" fill={OUTLINE_DARK} />
          {/* Arco cruzando */}
          <line x1="5" y1="11" x2="25" y2="25" stroke="#FDE68A" strokeWidth="1.8" />
        </g>
      ) : (
        <g stroke={accent} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <line x1="18.5" y1="13.5" x2="26.5" y2="5.5" />
          <circle cx="27.2" cy="4.8" r="1.5" fill={accent} />
          <path
            d="M12.5 10.5 C10 10.5 9.5 13 10.5 14.5 C7.5 15 5 18 6.8 22 C8.5 25.8 13.5 27 16.5 24.5 C19 22.2 18.5 19 17.5 17.5 C19 16.8 20.5 15 19.2 12.8 C18 10.8 15 10.5 12.5 10.5 Z"
            fill={`${accent}22`}
          />
          <line x1="5" y1="11" x2="25" y2="25" strokeOpacity="0.85" />
        </g>
      )}
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* 10. Harmônica / Gaita de Boca                                              */
/* -------------------------------------------------------------------------- */
export function IconHarmonica({ theme = "dark", size = 24, color, className, style }: BandIconProps) {
  const isInfantil = theme === "infantil";
  const accent = color ?? "#14B8A6";

  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} style={style}>
      {isInfantil ? (
        <g stroke={OUTLINE_DARK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <g transform="rotate(-24 16 16)">
            {/* Capa metálica superior */}
            <rect x="4" y="10" width="24" height="12" rx="3.5" fill="#CBD5E1" />
            {/* Miolo colorido com os furos */}
            <rect x="5" y="14" width="22" height="5" rx="1.5" fill={accent} />
            {/* Furos da gaita */}
            {[8, 11.5, 15, 18.5, 22].map((x) => (
              <rect key={x} x={x} y="15.3" width="2" height="2.4" rx="0.5" fill={OUTLINE_DARK} stroke="none" />
            ))}
            <line x1="7" y1="12" x2="25" y2="12" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="1.4" />
          </g>
        </g>
      ) : (
        <g stroke={accent} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <g transform="rotate(-24 16 16)">
            <rect x="4" y="10.5" width="24" height="11" rx="3" fill={`${accent}20`} />
            <line x1="4.5" y1="14.5" x2="27.5" y2="14.5" />
            <line x1="4.5" y1="18.5" x2="27.5" y2="18.5" />
            {[8.5, 12.5, 16.5, 20.5].map((x) => (
              <circle key={x} cx={x} cy="16.5" r="0.9" fill={accent} stroke="none" />
            ))}
          </g>
        </g>
      )}
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* 11. Trompete                                                               */
/* -------------------------------------------------------------------------- */
export function IconTrumpet({ theme = "dark", size = 24, color, className, style }: BandIconProps) {
  const isInfantil = theme === "infantil";
  const accent = color ?? "#F59E0B";

  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} style={style}>
      {isInfantil ? (
        <g stroke={OUTLINE_DARK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {/* Tubo principal + campana aberta à direita */}
          <path d="M5 15 H19 L27 9.5 V22.5 L19 17 H5 Z" fill={accent} />
          {/* Volta do tubo inferior */}
          <rect x="9" y="17" width="10" height="4.5" rx="2.2" fill="#FBBF24" />
          {/* 3 pistos verticais */}
          <line x1="12" y1="11.5" x2="12" y2="19" strokeWidth="2" />
          <line x1="15" y1="11.5" x2="15" y2="19" strokeWidth="2" />
          <line x1="18" y1="11.5" x2="18" y2="19" strokeWidth="2" />
          {/* Bocal à esquerda */}
          <path d="M3.5 13.5 V18.5" strokeWidth="2.4" />
        </g>
      ) : (
        <g stroke={accent} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 15 H19 L27 9.5 V22.5 L19 17 H5 Z" fill={`${accent}22`} />
          <rect x="9.5" y="17" width="9" height="4" rx="2" />
          <line x1="12.5" y1="11.5" x2="12.5" y2="17" />
          <line x1="15.5" y1="11.5" x2="15.5" y2="17" />
          <line x1="3.5" y1="13.5" x2="3.5" y2="18.5" />
        </g>
      )}
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* 12. Percussão (Pandeiro)                                                   */
/* -------------------------------------------------------------------------- */
export function IconPercussion({ theme = "dark", size = 24, color, className, style }: BandIconProps) {
  const isInfantil = theme === "infantil";
  const accent = color ?? "#22C55E";

  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} style={style}>
      {isInfantil ? (
        <g stroke={OUTLINE_DARK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="16" cy="16" r="10.5" fill={accent} />
          <circle cx="16" cy="16" r="6.8" fill="#FAF4E6" />
          {/* Platinelas prateadas */}
          <circle cx="16" cy="7.2" r="1.4" fill="#E2E8F0" />
          <circle cx="16" cy="24.8" r="1.4" fill="#E2E8F0" />
          <circle cx="7.2" cy="16" r="1.4" fill="#E2E8F0" />
          <circle cx="24.8" cy="16" r="1.4" fill="#E2E8F0" />
        </g>
      ) : (
        <g stroke={accent} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="16" cy="16" r="10.5" fill={`${accent}20`} />
          <circle cx="16" cy="16" r="6.5" />
          <circle cx="16" cy="7.5" r="1" fill={accent} />
          <circle cx="16" cy="24.5" r="1" fill={accent} />
          <circle cx="7.5" cy="16" r="1" fill={accent} />
          <circle cx="24.5" cy="16" r="1" fill={accent} />
        </g>
      )}
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* 13. Outros / FX (Faixa "other" do Demucs)                                  */
/* -------------------------------------------------------------------------- */
export function IconOther({ theme = "dark", size = 24, color, className, style }: BandIconProps) {
  const isInfantil = theme === "infantil";
  const accent = color ?? "#8B5CF6";

  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} style={style}>
      {isInfantil ? (
        <g stroke={OUTLINE_DARK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M16 4 L18.8 11.2 L26.5 12 L20.6 17 L22.4 24.5 L16 20.4 L9.6 24.5 L11.4 17 L5.5 12 L13.2 11.2 Z"
            fill={accent}
          />
          <circle cx="25" cy="6" r="2" fill="#38BDF8" />
          <circle cx="7" cy="25" r="1.8" fill="#FBBF24" />
        </g>
      ) : (
        <g stroke={accent} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="6" y1="13" x2="6" y2="19" />
          <line x1="11" y1="8" x2="11" y2="24" />
          <line x1="16" y1="5" x2="16" y2="27" />
          <line x1="21" y1="10" x2="21" y2="22" />
          <line x1="26" y1="14" x2="26" y2="18" />
        </g>
      )}
    </svg>
  );
}