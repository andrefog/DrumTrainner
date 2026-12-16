import type { NoteStyle } from "../prefs/uiPrefs";

const MODES: { id: NoteStyle; label: string }[] = [
  { id: "instruments", label: "Instrumentos" },
  { id: "shapes", label: "Formas" },
  { id: "notation", label: "Notação" },
];

/** Icon group for the three note drawings. Lives on the highway, not in settings. */
export function NoteStyleSwitch({
  noteStyle,
  onChange,
}: {
  noteStyle: NoteStyle;
  onChange: (style: NoteStyle) => void;
}) {
  return (
    <div className="note-style" role="group" aria-label="Estilo das notas">
      {MODES.map((mode) => (
        <button
          key={mode.id}
          type="button"
          className={noteStyle === mode.id ? "is-on" : ""}
          aria-pressed={noteStyle === mode.id}
          aria-label={mode.label}
          title={mode.label}
          onClick={() => onChange(mode.id)}
        >
          {iconFor(mode.id)}
        </button>
      ))}
    </div>
  );
}

function iconFor(style: NoteStyle) {
  if (style === "instruments") return <DrumGlyph />;
  if (style === "shapes") return <ShapeGlyph />;
  return <StaffGlyph />;
}

function DrumGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <ellipse cx="12" cy="8" rx="7" ry="3" />
      <path d="M5 8v7c0 1.7 3.1 3 7 3s7-1.3 7-3V8" />
      <path d="M9 11.5v4M12 12v4M15 11.5v4" />
    </svg>
  );
}

function ShapeGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <circle cx="8" cy="15" r="4" />
      <path d="M16 4l4.5 6.5L16 17l-4.5-6.5z" />
    </svg>
  );
}

function StaffGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d="M4 7h16M4 11h16M4 15h16M4 19h16" />
      <ellipse cx="14" cy="13" rx="3.2" ry="2.4" transform="rotate(-20 14 13)" />
      <path d="M16.6 12.2V6.2" />
    </svg>
  );
}
