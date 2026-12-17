/** Winding achievement trail + golden star medal for "Aprender" */
export function MenuArtLearn({ size = 56 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 80 80" fill="none" aria-hidden="true">
      <path
        d="M16 66 C18 48 54 56 54 38 C54 27 45 24 40 24"
        stroke="#1E1B2E"
        strokeWidth="12"
        strokeLinecap="round"
      />
      <path
        d="M16 66 C18 48 54 56 54 38 C54 27 45 24 40 24"
        stroke="#FEF3C7"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <path
        d="M16 66 C18 48 54 56 54 38 C54 27 45 24 40 24"
        stroke="#F59E0B"
        strokeWidth="2.5"
        strokeDasharray="4 6"
        strokeLinecap="round"
      />
      <circle cx="16" cy="66" r="5" fill="#22C55E" stroke="#1E1B2E" strokeWidth="2.4" />
      <circle cx="38" cy="51" r="5" fill="#38BDF8" stroke="#1E1B2E" strokeWidth="2.4" />
      <path d="M31 32 L25 46 L34 42 L39 48 L41 34" fill="#EF4444" stroke="#1E1B2E" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M49 32 L55 46 L46 42 L41 48 L39 34" fill="#F43F5E" stroke="#1E1B2E" strokeWidth="2.4" strokeLinejoin="round" />
      <circle cx="40" cy="22" r="15" fill="#FACC15" stroke="#1E1B2E" strokeWidth="3" />
      <circle cx="40" cy="22" r="10.5" fill="#F59E0B" stroke="#FEF08A" strokeWidth="2" />
      <path
        d="M40 13.5 L42.4 18.6 L48 19.2 L43.8 23 L45 28.5 L40 25.6 L35 28.5 L36.2 23 L32 19.2 L37.6 18.6 Z"
        fill="#FFFBEB"
        stroke="#1E1B2E"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M65 14 L66.6 18 L70.5 19.5 L66.6 21 L65 25 L63.4 21 L59.5 19.5 L63.4 18 Z" fill="#FFFBEB" stroke="#1E1B2E" strokeWidth="1.4" />
    </svg>
  );
}

/** Energetic drum pad + crossed sticks + bolt for "Treinos" */
export function MenuArtPractice({ size = 56 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 80 80" fill="none" aria-hidden="true">
      <path d="M40 6 V13 M20 12 L25 18 M60 12 L55 18" stroke="#FEF08A" strokeWidth="3.5" strokeLinecap="round" />
      <g strokeLinecap="round">
        <line x1="15" y1="22" x2="43" y2="44" stroke="#1E1B2E" strokeWidth="8.5" />
        <line x1="15" y1="22" x2="43" y2="44" stroke="#E2B279" strokeWidth="4.2" />
        <circle cx="43" cy="44" r="3.6" fill="#FFFBEB" stroke="#1E1B2E" strokeWidth="2" />

        <line x1="65" y1="22" x2="37" y2="44" stroke="#1E1B2E" strokeWidth="8.5" />
        <line x1="65" y1="22" x2="37" y2="44" stroke="#E2B279" strokeWidth="4.2" />
        <circle cx="37" cy="44" r="3.6" fill="#FFFBEB" stroke="#1E1B2E" strokeWidth="2" />
      </g>
      <path d="M16 47 L16 62 A24 9 0 0 0 64 62 L64 47 Z" fill="#EF4444" stroke="#1E1B2E" strokeWidth="3" strokeLinejoin="round" />
      <path d="M22 50 V63 M34 54 V67 M46 54 V67 M58 50 V63" stroke="#CBD5E1" strokeWidth="2.8" strokeLinecap="round" />
      <ellipse cx="40" cy="47" rx="25" ry="9.5" fill="#CBD5E1" stroke="#1E1B2E" strokeWidth="3" />
      <ellipse cx="40" cy="47" rx="20" ry="6.5" fill="#FAF4E6" stroke="#1E1B2E" strokeWidth="2" />
      <path d="M62 28 L55 39 H61 L57 49 L68 35 H62 Z" fill="#FACC15" stroke="#1E1B2E" strokeWidth="2.2" strokeLinejoin="round" />
    </svg>
  );
}

/** Friendly guide bubble with "?" & stars for "Ajuda" */
export function MenuArtHelp({ size = 48 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 80 80" fill="none" aria-hidden="true">
      <path
        d="M16 38 C16 21 27 12 41 12 C56 12 66 22 66 38 C66 53 55 62 41 62 C36 62 31 61 27 59 L14 66 L19 52 C17 48 16 43 16 38 Z"
        fill="#FFFFFF"
        stroke="#1E1B2E"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      <path
        d="M22 36 C22 25 30 18 41 18 C52 18 60 25 60 36"
        stroke="#E0F2FE"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <path
        d="M32.5 30 C32.5 23.5 49 23 49 31 C49 36.5 41.5 37.5 41.5 43.5"
        stroke="#0284C7"
        strokeWidth="7.5"
        strokeLinecap="round"
      />
      <circle cx="41.5" cy="52.5" r="4.2" fill="#F59E0B" stroke="#1E1B2E" strokeWidth="2.2" />
      <path d="M66 10 L67.8 14.5 L72 16 L67.8 17.5 L66 22 L64.2 17.5 L60 16 L64.2 14.5 Z" fill="#FDE047" stroke="#1E1B2E" strokeWidth="1.6" />
    </svg>
  );
}

/** Dual avatars + curved swap arrow for "Trocar perfil" */
export function MenuArtSwitchProfile({ size = 48 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 80 80" fill="none" aria-hidden="true">
      <circle cx="52" cy="27" r="10.5" fill="#FDE2C4" stroke="#1E1B2E" strokeWidth="2.8" />
      <path d="M36 53 C38 41 66 41 68 53 Z" fill="#38BDF8" stroke="#1E1B2E" strokeWidth="2.8" strokeLinejoin="round" />
      <polygon points="18,22 21,12 28,19" fill="#E879F9" stroke="#1E1B2E" strokeWidth="2.4" strokeLinejoin="round" />
      <polygon points="38,22 35,12 28,19" fill="#38BDF8" stroke="#1E1B2E" strokeWidth="2.4" strokeLinejoin="round" />
      <circle cx="28" cy="30" r="11.5" fill="#FDE2C4" stroke="#1E1B2E" strokeWidth="2.8" />
      <circle cx="24" cy="30" r="1.7" fill="#1E1B2E" />
      <circle cx="32" cy="30" r="1.7" fill="#1E1B2E" />
      <path d="M24 35 Q28 38.5 32 35" stroke="#1E1B2E" strokeWidth="2" strokeLinecap="round" />
      <path d="M11 56 C13 44 43 44 45 56 Z" fill="#EC4899" stroke="#1E1B2E" strokeWidth="2.8" strokeLinejoin="round" />
      <path d="M24 64 Q40 74 56 64" stroke="#1E1B2E" strokeWidth="6" strokeLinecap="round" />
      <path d="M24 64 Q40 74 56 64" stroke="#FDE047" strokeWidth="3" strokeLinecap="round" />
      <path d="M51 60 L58 63.5 L53.5 70" fill="#FDE047" stroke="#1E1B2E" strokeWidth="2.2" strokeLinejoin="round" />
    </svg>
  );
}

/** Seamless two-pass cartoon gear for "Configurações" / "Ajustes" */
export function MenuArtSettings({ size = 46 }: { size?: number }) {
  const toothAngles = [0, 45, 90, 135];
  return (
    <svg width={size} height={size} viewBox="0 0 80 80" fill="none" aria-hidden="true">
      <g fill="#1E1B2E">
        {toothAngles.map((deg) => (
          <rect key={`o-${deg}`} x="30" y="9" width="20" height="62" rx="7" transform={`rotate(${deg} 40 40)`} />
        ))}
        <circle cx="40" cy="40" r="24" />
      </g>
      <g fill="#CBD5E1">
        {toothAngles.map((deg) => (
          <rect key={`f-${deg}`} x="33.5" y="12.5" width="13" height="55" rx="4.5" transform={`rotate(${deg} 40 40)`} />
        ))}
        <circle cx="40" cy="40" r="20.5" />
      </g>
      <path d="M26 28 A18 18 0 0 1 54 28" stroke="#FFFFFF" strokeOpacity="0.65" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="40" cy="40" r="10.5" fill="#F59E0B" stroke="#1E1B2E" strokeWidth="3" />
      <circle cx="40" cy="40" r="4.5" fill="#FEF3C7" stroke="#1E1B2E" strokeWidth="2.2" />
    </svg>
  );
}

/** Electronic drum MIDI module for "Dispositivo" */
export function MenuArtDevice({ size = 46 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 80 80" fill="none" aria-hidden="true">
      <path d="M64 36 C74 36 74 58 60 66" stroke="#1E1B2E" strokeWidth="6" strokeLinecap="round" />
      <path d="M64 36 C74 36 74 58 60 66" stroke="#94A3B8" strokeWidth="2.6" strokeLinecap="round" />
      <rect x="10" y="18" width="54" height="44" rx="10" fill="#334155" stroke="#1E1B2E" strokeWidth="3.2" />
      <rect x="17" y="25" width="40" height="14" rx="4" fill="#0EA5E9" stroke="#1E1B2E" strokeWidth="2.2" />
      <path d="M21 32 H26 L29 28 L33 36 L36 32 H42" stroke="#E0F2FE" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="17" y="45" width="11" height="10" rx="3" fill="#F97316" stroke="#1E1B2E" strokeWidth="2" />
      <rect x="31.5" y="45" width="11" height="10" rx="3" fill="#EF4444" stroke="#1E1B2E" strokeWidth="2" />
      <rect x="46" y="45" width="11" height="10" rx="3" fill="#22C55E" stroke="#1E1B2E" strokeWidth="2" />
    </svg>
  );
}

/** Colorful folder with musical note for "Arquivo" */
export function MenuArtFolder({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <path
        d="M3 8 C3 6.3 4.3 5 6 5 H11 L13.5 8 H22 C23.7 8 25 9.3 25 11 V21 C25 22.7 23.7 24 22 24 H6 C4.3 24 3 22.7 3 21 Z"
        fill="#FBBF24"
        stroke="#1E1B2E"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <rect x="3" y="11" width="22" height="12" rx="3" fill="#FDE047" stroke="#1E1B2E" strokeWidth="2" />
      <circle cx="13" cy="18.2" r="2" fill="#1E1B2E" />
      <path d="M15 18.2 V13.5 L18.5 14.5" stroke="#1E1B2E" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
