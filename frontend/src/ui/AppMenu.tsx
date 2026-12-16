import { useRef } from "react";
import type { LocalChart } from "../charts/library";
import type { NamedBytes } from "../import/bytes";
import type { Song } from "../song/types";
import { THEME_IDS, THEME_LABEL, type ThemeId } from "../theme/themes";
import { SongSearch } from "./SongSearch";

const CHART_ACCEPT = ".sng,.chart,.mid,.midi,.zip,.json,.ini";

export function AppMenu({
  busy,
  theme,
  error,
  onClose,
  onFile,
  onPackage,
  onDrills,
  onMapping,
  onSettings,
  onHelp,
  onKit,
  onTheme,
  onProfiles,
  onLearn,
  learnLabel,
  localCharts,
  onOpenLocal,
  onRenameLocal,
  onRemoveLocal,
}: {
  busy: boolean;
  theme: ThemeId;
  error: string;
  onClose: () => void;
  onFile: (file: File) => void;
  onPackage: (file: NamedBytes) => void;
  onDrills: () => void;
  onMapping: () => void;
  onSettings: () => void;
  onHelp: () => void;
  onKit: () => void;
  onTheme: (theme: ThemeId) => void;
  onProfiles: () => void;
  onLearn: () => void;
  learnLabel: string;
  localCharts: readonly LocalChart[];
  onOpenLocal: (song: Song) => void;
  onRenameLocal: (id: string, label: string) => void;
  onRemoveLocal: (id: string) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <div className="menu-layer" data-screen="menu">
      <button type="button" className="menu-scrim" aria-label="Fechar menu" onClick={onClose} />
      <nav className="menu-drawer" aria-label="Menu">
        <div className="menu-search-row">
          <SongSearch
            disabled={busy}
            local={localCharts}
            onPick={onPackage}
            onOpenLocal={onOpenLocal}
            onRenameLocal={onRenameLocal}
            onRemoveLocal={onRemoveLocal}
          />
          <button type="button" className="btn" aria-label="Abrir arquivo" title="Abrir arquivo" onClick={() => fileRef.current?.click()}>
            Arquivo
          </button>
          <input
            ref={fileRef}
            type="file"
            hidden
            accept={CHART_ACCEPT}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) onFile(file);
            }}
          />
        </div>
        {error ? <p className="menu-error" role="alert">{error}</p> : null}
        <div className="menu-grid">
          <button type="button" className="menu-item kid-card" onClick={onLearn}>{learnLabel}</button>
          <button type="button" className="menu-item kid-card" onClick={onDrills}>Treinos</button>
          <button type="button" className="menu-item kid-card" onClick={onMapping}>Dispositivo</button>
          <button type="button" className="menu-item kid-card" onClick={onSettings}>Configurações</button>
          <button type="button" className="menu-item kid-card" onClick={onKit}>Kit</button>
          <button type="button" className="menu-item kid-card" onClick={onHelp}>Ajuda</button>
          <button type="button" className="menu-item kid-card" onClick={onProfiles}>Trocar perfil</button>
        </div>
        <div className="menu-theme" role="group" aria-label="Tema">
          <span>Tema</span>
          {THEME_IDS.map((id) => (
            <button key={id} type="button" className={`choice${theme === id ? " is-on" : ""}`} aria-pressed={theme === id} onClick={() => onTheme(id)}>
              {THEME_LABEL[id]}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
