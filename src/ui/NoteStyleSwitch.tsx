import type { NoteStyle } from "../prefs/uiPrefs";
import { getThemeById, type ThemeId } from "../theme/themes";
import { NoteStyleIcon } from "./NoteStyleIcons";

const MODES: { id: NoteStyle; label: string }[] = [
  { id: "instruments", label: "Instrumentos" },
  { id: "shapes", label: "Formas" },
  { id: "notation", label: "Notação" },
];

/** Icon group for the three note drawings. Lives on the highway, not in settings. */
export function NoteStyleSwitch({
  noteStyle,
  theme,
  onChange,
}: {
  noteStyle: NoteStyle;
  theme: ThemeId;
  onChange: (style: NoteStyle) => void;
}) {
  // Dark studio themes use the outlined drawing; light themes use the filled drawing.
  const look = getThemeById(theme).colorScheme === "dark" ? "dark" : "infantil";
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
          <NoteStyleIcon styleId={mode.id} theme={look} size={26} />
        </button>
      ))}
    </div>
  );
}
