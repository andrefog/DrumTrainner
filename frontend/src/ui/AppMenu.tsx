import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { LocalChart } from "../charts/library";
import type { DrumChartHit } from "../enchor/map";
import type { NamedBytes } from "../import/bytes";
import type { SavedSongEntry } from "../songs/shelf";
import type { Song } from "../song/types";
import { getAllThemes, getThemeById, type ExperienceMode, type ThemeId } from "../theme/themes";
import {
  MenuArtDevice,
  MenuArtFolder,
  MenuArtHelp,
  MenuArtLearn,
  MenuArtPractice,
  MenuArtSettings,
  MenuArtSwitchProfile,
} from "./MenuArt";
import { SongSearch } from "./SongSearch";
import { FavoriteStarIcon, SongShelfPanel, type ShelfTab } from "./SongShelfPanel";

const CHART_ACCEPT = ".sng,.chart,.mid,.midi,.zip,.json,.ini";

export function AppMenu({
  busy,
  experienceMode = "adult",
  theme,
  error,
  onClose,
  onFile,
  onPackage,
  onDrills,
  onMapping,
  onSettings,
  onHelp,
  onTheme,
  onProfiles,
  onLearn,
  learnLabel,
  localCharts,
  onOpenLocal,
  onRenameLocal,
  onRemoveLocal,
  historySongs,
  favoriteSongs,
  shelfBusyId,
  isSongFavorite,
  onOpenSavedSong,
  onToggleSavedFavorite,
}: {
  busy: boolean;
  experienceMode?: ExperienceMode;
  theme: ThemeId;
  error: string;
  onClose: () => void;
  onFile: (file: File) => void;
  onPackage: (file: NamedBytes, hit?: DrumChartHit) => void;
  onDrills: () => void;
  onMapping: () => void;
  onSettings: () => void;
  onHelp: () => void;
  onTheme: (theme: ThemeId) => void;
  onProfiles: () => void;
  onLearn: () => void;
  learnLabel: string;
  localCharts: readonly LocalChart[];
  onOpenLocal: (song: Song, chartId?: string) => void;
  onRenameLocal: (id: string, label: string) => void;
  onRemoveLocal: (id: string) => void;
  historySongs: readonly SavedSongEntry[];
  favoriteSongs: readonly SavedSongEntry[];
  shelfBusyId: string | null;
  isSongFavorite: (id: string) => boolean;
  onOpenSavedSong: (entry: SavedSongEntry) => void;
  onToggleSavedFavorite: (entry: SavedSongEntry) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [resultsHost, setResultsHost] = useState<HTMLDivElement | null>(null);
  const [shelfTab, setShelfTab] = useState<ShelfTab | null>(null);
  const [searchActive, setSearchActive] = useState(false);
  const [subviewState, setSubviewState] = useState<{ theme: ThemeId; view: "root" | "settings" }>({
    theme,
    view: "root",
  });
  const themeDef = getThemeById(theme);
  const isKidsMode = experienceMode === "kids";
  const subview = subviewState.theme === theme && isKidsMode ? subviewState.view : "root";
  const setSubview = (view: "root" | "settings") => setSubviewState({ theme, view });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="menu-layer" data-screen="menu">
      <button type="button" className="menu-scrim" aria-label="Fechar menu" onClick={onClose} />
      <nav
        className={`menu-drawer is-mode-${experienceMode} is-scheme-${themeDef.colorScheme}`}
        data-experience-mode={experienceMode}
        data-menu-layout={experienceMode}
        role="dialog"
        aria-label="Menu principal"
      >
        {subview === "root" || !isKidsMode ? (
          <>
            <SongSearch
              disabled={busy}
              experienceMode={experienceMode}
              theme={theme}
              resultsHost={resultsHost}
              local={localCharts}
              onPick={onPackage}
              onOpenLocal={onOpenLocal}
              onRenameLocal={onRenameLocal}
              onRemoveLocal={onRemoveLocal}
              onQueryActive={(active) => {
                setSearchActive(active);
                if (active) setShelfTab(null);
              }}
              trailing={
                <>
                  <button
                    type="button"
                    className={`menu-file-btn${isKidsMode ? " candy-pill-white" : ""}`}
                    aria-label="Abrir arquivo"
                    title="Abrir arquivo"
                    onClick={() => fileRef.current?.click()}
                  >
                    <MenuArtFolder size={20} />
                    <span>Arquivo</span>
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
                </>
              }
            />
            {error ? <p className="menu-error" role="alert">{error}</p> : null}

            <div className="menu-shelf-tabs" role="group" aria-label="Listas de músicas">
              <button
                type="button"
                className={`menu-shelf-tab${shelfTab === "history" && !searchActive ? " is-on" : ""}${isKidsMode ? " candy-pill-white" : ""}`}
                aria-pressed={shelfTab === "history" && !searchActive}
                onClick={() => setShelfTab((cur) => (cur === "history" ? null : "history"))}
              >
                <HistoryClockIcon />
                <span>Histórico</span>
                <span className="menu-shelf-badge">{historySongs.length}</span>
              </button>
              <button
                type="button"
                className={`menu-shelf-tab${shelfTab === "favorites" && !searchActive ? " is-on" : ""}${isKidsMode ? " candy-pill-white" : ""}`}
                aria-pressed={shelfTab === "favorites" && !searchActive}
                onClick={() => setShelfTab((cur) => (cur === "favorites" ? null : "favorites"))}
              >
                <FavoriteStarIcon filled={shelfTab === "favorites" && !searchActive} size={15} />
                <span>Favoritos</span>
                <span className="menu-shelf-badge">{favoriteSongs.length}</span>
              </button>
            </div>

            {isKidsMode ? (
              <div className="menu-infantil-stack">
                <div className="menu-grid-infantil-hero">
                  <button
                    type="button"
                    className="menu-card-infantil is-hero"
                    style={{ "--menu-color": "#F59E0B" } as CSSProperties}
                    onClick={onLearn}
                  >
                    <MenuArtLearn size={62} />
                    <span className="menu-card-title label-stroke-sm">{learnLabel}</span>
                  </button>
                  <button
                    type="button"
                    className="menu-card-infantil is-hero"
                    style={{ "--menu-color": "#EC4899" } as CSSProperties}
                    onClick={onDrills}
                  >
                    <MenuArtPractice size={62} />
                    <span className="menu-card-title label-stroke-sm">Treinos</span>
                  </button>
                </div>

                <div className="menu-grid-infantil-row">
                  <button
                    type="button"
                    className="menu-card-infantil is-compact"
                    style={{ "--menu-color": "#0EA5E9" } as CSSProperties}
                    onClick={onHelp}
                  >
                    <MenuArtHelp size={48} />
                    <span className="menu-card-label label-stroke-sm">Ajuda</span>
                  </button>
                  <button
                    type="button"
                    className="menu-card-infantil is-compact"
                    style={{ "--menu-color": "#8B5CF6" } as CSSProperties}
                    onClick={onProfiles}
                  >
                    <MenuArtSwitchProfile size={48} />
                    <span className="menu-card-label label-stroke-sm">Trocar perfil</span>
                  </button>
                  <button
                    type="button"
                    className="menu-card-infantil is-compact"
                    style={{ "--menu-color": "#64748B" } as CSSProperties}
                    onClick={() => setSubview("settings")}
                  >
                    <MenuArtSettings size={46} />
                    <span className="menu-card-label label-stroke-sm">Ajustes</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="menu-adult-stack">
                <div className="menu-grid-adult">
                  <button
                    type="button"
                    className="menu-card-dark"
                    style={{ "--menu-color": "#F59E0B" } as CSSProperties}
                    onClick={onLearn}
                  >
                    <MenuArtLearn size={46} />
                    <span>{learnLabel}</span>
                  </button>
                  <button
                    type="button"
                    className="menu-card-dark"
                    style={{ "--menu-color": "#EC4899" } as CSSProperties}
                    onClick={onDrills}
                  >
                    <MenuArtPractice size={46} />
                    <span>Treinos</span>
                  </button>
                  <button
                    type="button"
                    className="menu-card-dark"
                    style={{ "--menu-color": "#38BDF8" } as CSSProperties}
                    onClick={onMapping}
                  >
                    <MenuArtDevice size={44} />
                    <span>Dispositivo</span>
                  </button>
                  <button
                    type="button"
                    className="menu-card-dark"
                    style={{ "--menu-color": "#94A3B8" } as CSSProperties}
                    onClick={onSettings}
                  >
                    <MenuArtSettings size={44} />
                    <span>Configurações</span>
                  </button>
                  <button
                    type="button"
                    className="menu-card-dark"
                    style={{ "--menu-color": "#0EA5E9" } as CSSProperties}
                    onClick={onHelp}
                  >
                    <MenuArtHelp size={44} />
                    <span>Ajuda</span>
                  </button>
                  <button
                    type="button"
                    className="menu-card-dark"
                    style={{ "--menu-color": "#8B5CF6" } as CSSProperties}
                    onClick={onProfiles}
                  >
                    <MenuArtSwitchProfile size={44} />
                    <span>Trocar perfil</span>
                  </button>
                </div>

                <div className="menu-theme" role="group" aria-label="Tema">
                  <span className="menu-theme-label">Tema</span>
                  <div className="menu-theme-pills">
                    {getAllThemes().map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className={`menu-theme-choice${theme === item.id ? " is-on" : ""}`}
                        aria-pressed={theme === item.id}
                        onClick={() => onTheme(item.id)}
                      >
                        <span className="menu-theme-swatches" aria-hidden="true">
                          {item.previewSwatches.map((color, idx) => (
                            <span key={idx} className="menu-theme-dot" style={{ background: color }} />
                          ))}
                        </span>
                        <span>{item.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="menu-settings-subview">
            <div className="menu-subview-head">
              <button
                type="button"
                className="menu-back-btn candy-pill-white"
                onClick={() => setSubview("root")}
              >
                ← Voltar
              </button>
              <span className="menu-subview-title">Configurações</span>
              <span className="menu-adult-badge">Adulto</span>
            </div>

            <button
              type="button"
              className="menu-card-infantil is-wide"
              style={{ "--menu-color": "#38BDF8" } as CSSProperties}
              onClick={onMapping}
            >
              <MenuArtDevice size={52} />
              <div className="menu-card-copy">
                <div className="menu-card-title label-stroke-sm">Dispositivo / MIDI</div>
                <div className="menu-card-sub label-stroke-sm">Mapear pads e restaurar cores</div>
              </div>
            </button>

            <button
              type="button"
              className="menu-card-infantil is-wide"
              style={{ "--menu-color": "#64748B" } as CSSProperties}
              onClick={onSettings}
            >
              <MenuArtSettings size={48} />
              <div className="menu-card-copy">
                <div className="menu-card-title label-stroke-sm">Preferências &amp; Áudio</div>
                <div className="menu-card-sub label-stroke-sm">Latência, cores e volume guia</div>
              </div>
            </button>
          </div>
        )}
      </nav>
      <div ref={setResultsHost} className="menu-results-host" />
      {shelfTab && !searchActive && (subview === "root" || !isKidsMode) ? (
        <SongShelfPanel
          tab={shelfTab}
          experienceMode={experienceMode}
          theme={theme}
          host={resultsHost}
          items={shelfTab === "favorites" ? favoriteSongs : historySongs}
          busyId={shelfBusyId}
          isFavorite={isSongFavorite}
          onOpen={onOpenSavedSong}
          onToggleFavorite={onToggleSavedFavorite}
          onClose={() => setShelfTab(null)}
        />
      ) : null}
    </div>
  );
}

function HistoryClockIcon() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </svg>
  );
}
