import { useState } from "react";
import { createPortal } from "react-dom";
import type { SavedSongEntry } from "../songs/shelf";
import { getThemeById, type ExperienceMode, type ThemeId } from "../theme/themes";

export type ShelfTab = "history" | "favorites";

const KIND_LABEL: Record<SavedSongEntry["kind"], string> = {
  enchor: "enchor.us",
  file: "Arquivo local",
  local: "Editada",
  preset: "Treino",
};

type Props = {
  tab: ShelfTab;
  experienceMode?: ExperienceMode;
  theme: ThemeId;
  host: HTMLElement | null;
  items: readonly SavedSongEntry[];
  busyId: string | null;
  isFavorite: (id: string) => boolean;
  onOpen: (entry: SavedSongEntry) => void;
  onToggleFavorite: (entry: SavedSongEntry) => void;
  onClose: () => void;
};

/**
 * Floating translucent side panel for History (last 10) and Favorites (newest first).
 * Reuses the exact `.menu-results-panel` visual container as the Enchor search panel.
 */
export function SongShelfPanel({
  tab,
  experienceMode = "adult",
  theme,
  host,
  items,
  busyId,
  isFavorite,
  onOpen,
  onToggleFavorite,
  onClose,
}: Props) {
  const themeDef = getThemeById(theme);
  const themeClass = `is-mode-${experienceMode} is-scheme-${themeDef.colorScheme}`;
  const heading = tab === "favorites" ? "Favoritos" : "Histórico";
  const emptyText =
    tab === "favorites"
      ? "Nenhuma música favorita ainda. Clique na estrela ao lado do nome da música para salvar aqui."
      : "As últimas 10 músicas abertas aparecerão aqui.";

  const panel = (
    <aside
      className={`menu-results-panel ${themeClass}`}
      role="region"
      aria-label={heading}
      data-shelf-tab={tab}
    >
      <div className="menu-results-head">
        <div className="menu-results-title">
          <span>{heading}</span>
          <span className="menu-results-count">
            {items.length} {items.length === 1 ? "música" : "músicas"}
          </span>
        </div>
        <button
          type="button"
          className="menu-results-close"
          aria-label={`Fechar ${heading.toLowerCase()}`}
          onClick={onClose}
        >
          ✕
        </button>
      </div>

      <div className="menu-results-body">
        {items.length === 0 ? (
          <p className="menu-results-status">{emptyText}</p>
        ) : (
          <ul className="menu-hits">
            {items.map((entry) => {
              const fav = isFavorite(entry.id);
              const loadingThis = busyId === entry.id;
              const metaParts = [
                entry.charter || KIND_LABEL[entry.kind],
                entry.durationLabel && entry.durationLabel !== "—" ? entry.durationLabel : "",
              ].filter(Boolean);

              return (
                <li key={entry.id} className="menu-shelf-row">
                  <button
                    type="button"
                    className="menu-hit-btn"
                    disabled={Boolean(busyId)}
                    onClick={() => onOpen(entry)}
                  >
                    <ShelfCover src={entry.albumArtUrl ?? null} local={entry.kind === "local" || entry.kind === "preset"} />
                    <span className="menu-hit-body">
                      <strong>{entry.title}</strong>
                      {entry.artist ? <span className="menu-hit-artist">{entry.artist}</span> : null}
                      {metaParts.length > 0 ? <span className="menu-hit-meta">{metaParts.join(" · ")}</span> : null}
                    </span>
                    <span className="menu-hit-action" aria-hidden="true">
                      {loadingThis ? "…" : "→"}
                    </span>
                  </button>
                  <button
                    type="button"
                    className={`menu-shelf-fav${fav ? " is-on" : ""}`}
                    aria-label={fav ? `Remover ${entry.title} dos favoritos` : `Favoritar ${entry.title}`}
                    title={fav ? "Remover dos favoritos" : "Favoritar"}
                    aria-pressed={fav}
                    onClick={() => onToggleFavorite(entry)}
                  >
                    <FavoriteStarIcon filled={fav} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </aside>
  );

  return host ? createPortal(panel, host) : panel;
}

export function FavoriteStarIcon({ filled, size = 18 }: { filled: boolean; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path
        d="M12 3.4l2.4 4.9 5.4.8-3.9 3.8.9 5.4L12 15.8l-4.8 2.5.9-5.4-3.9-3.8 5.4-.8z"
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ShelfCover({ src, local }: { src: string | null; local: boolean }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImg = Boolean(src) && failedSrc !== src;
  return (
    <span className={`menu-hit-cover${local ? " is-local" : ""}`} aria-hidden="true">
      {showImg ? (
        <img src={src!} alt="" loading="lazy" decoding="async" onError={() => setFailedSrc(src)} />
      ) : (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9" opacity="0.35" />
          <path d="M9 16V8l7-2v8" />
          <circle cx="7.5" cy="16" r="1.8" fill="currentColor" />
          <circle cx="14.5" cy="14" r="1.8" fill="currentColor" />
        </svg>
      )}
    </span>
  );
}
