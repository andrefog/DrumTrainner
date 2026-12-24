import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { editedLabel, matchingLocalCharts, type LocalChart } from "../charts/library";
import { downloadChart, EnchorError, searchDrumCharts } from "../enchor/client";
import { ENCHOR_SITE } from "../enchor/links";
import { sngFileName, type DrumChartHit } from "../enchor/map";
import type { NamedBytes } from "../import/bytes";
import { rankTitles } from "../search/titleMatch";
import type { Song } from "../song/types";
import { getThemeById, type ExperienceMode, type ThemeId } from "../theme/themes";

type SearchState = {
  query: string;
  hits: DrumChartHit[];
  error: string;
};

const EMPTY_SEARCH: SearchState = { query: "", hits: [], error: "" };

export function SongSearch({
  disabled,
  experienceMode = "adult",
  theme = "studio-dark",
  resultsHost = null,
  local,
  onPick,
  onOpenLocal,
  onRenameLocal,
  onRemoveLocal,
  onQueryActive,
  trailing,
}: {
  disabled?: boolean;
  experienceMode?: ExperienceMode;
  theme?: ThemeId;
  resultsHost?: HTMLElement | null;
  local: readonly LocalChart[];
  onPick: (file: NamedBytes, hit?: DrumChartHit) => void;
  onOpenLocal: (song: Song, chartId?: string) => void;
  onRenameLocal: (id: string, label: string) => void;
  onRemoveLocal: (id: string) => void;
  onQueryActive?: (active: boolean) => void;
  /** Optional sibling button placed on the right of the search input (e.g. Arquivo). */
  trailing?: ReactNode;
}) {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<SearchState>(EMPTY_SEARCH);
  const [downloadError, setDownloadError] = useState("");
  const [busy, setBusy] = useState("");
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const trimmed = query.trim();

  useEffect(() => {
    onQueryActive?.(Boolean(trimmed));
  }, [trimmed, onQueryActive]);

  useEffect(() => {
    if (!trimmed) return;
    let alive = true;
    const handle = window.setTimeout(() => {
      void searchDrumCharts(trimmed, 1)
        .then((page) => {
          if (!alive) return;
          const ranked = rankTitles(trimmed, page.hits);
          const seen = new Set<string>();
          const unique = ranked.filter((hit) => {
            if (seen.has(hit.md5)) return false;
            seen.add(hit.md5);
            return true;
          });
          setResult({
            query: trimmed,
            hits: unique,
            error: unique.length ? "" : "Nenhuma música encontrada para esse título.",
          });
        })
        .catch((err: unknown) => {
          if (!alive) return;
          setResult({
            query: trimmed,
            hits: [],
            error: err instanceof Error ? err.message : "Não foi possível buscar.",
          });
        });
    }, 280);
    return () => {
      alive = false;
      window.clearTimeout(handle);
    };
  }, [trimmed]);

  async function load(hit: DrumChartHit) {
    setBusy(hit.md5);
    setDownloadError("");
    try {
      const data = await downloadChart(hit, () => {});
      onPick({ name: sngFileName(hit), data }, hit);
    } catch (err) {
      const link = err instanceof EnchorError ? err.directUrl : hit.downloadUrl;
      const msg = err instanceof Error ? err.message : "Não foi possível baixar.";
      setDownloadError(link ? `${msg} ${link}` : msg);
    } finally {
      setBusy("");
    }
  }

  function clearSearch() {
    setQuery("");
    setResult(EMPTY_SEARCH);
    setDownloadError("");
  }

  const searching = Boolean(trimmed) && result.query !== trimmed;
  const visible = trimmed && result.query === trimmed ? result.hits : [];
  const edited = trimmed ? matchingLocalCharts(trimmed, local) : [];
  const totalCount = edited.length + visible.length;
  const message = downloadError || (trimmed && !searching && totalCount === 0 ? result.error : "");
  const themeDef = getThemeById(theme);
  const themeClass = `is-mode-${experienceMode} is-scheme-${themeDef.colorScheme}`;

  const resultsPanel = trimmed ? (
    <aside
      className={`menu-results-panel ${themeClass}`}
      role="region"
      aria-label="Resultados da busca"
    >
      <div className="menu-results-head">
        <div className="menu-results-title">
          <span>Resultados</span>
          <span className="menu-results-count">
            {searching ? "Buscando…" : `${totalCount} ${totalCount === 1 ? "música" : "músicas"}`}
          </span>
        </div>
        <button
          type="button"
          className="menu-results-close"
          aria-label="Fechar resultados"
          onClick={clearSearch}
        >
          ✕
        </button>
      </div>

      <div className="menu-results-body">
        {searching && edited.length === 0 ? (
          <p className="menu-results-status">Buscando no enchor.us…</p>
        ) : null}

        {message ? <p className="menu-error" role="alert">{message}</p> : null}

        {totalCount > 0 ? (
          <ul className="menu-hits">
            {edited.map((chart) => (
              <li key={chart.id} data-edited="yes" className="menu-hit-local">
                {renameId === chart.id ? (
                  <form
                    className="menu-rename"
                    onSubmit={(event) => {
                      event.preventDefault();
                      onRenameLocal(chart.id, renameValue);
                      setRenameId(null);
                    }}
                  >
                    <input aria-label="Novo nome" value={renameValue} onChange={(event) => setRenameValue(event.target.value)} />
                    <button type="submit" className="btn tiny">Salvar</button>
                  </form>
                ) : (
                  <button type="button" className="menu-hit-btn" disabled={Boolean(busy)} onClick={() => onOpenLocal(chart.song, chart.id)}>
                    <AlbumCover src={null} local />
                    <span className="menu-hit-body">
                      <strong>{editedLabel(chart)}</strong>
                      {chart.artist ? <span className="menu-hit-artist">{chart.artist}</span> : null}
                      <span className="menu-hit-meta">Editada localmente</span>
                    </span>
                  </button>
                )}
                <span className="menu-local-actions">
                  <button
                    type="button"
                    className="btn tiny"
                    onClick={() => {
                      setRenameId(chart.id);
                      setRenameValue(chart.label);
                    }}
                  >
                    Renomear
                  </button>
                  <button type="button" className="btn tiny" onClick={() => onRemoveLocal(chart.id)}>
                    Apagar
                  </button>
                </span>
              </li>
            ))}

            {visible.map((hit, index) => {
              const loadingThis = busy === hit.md5;
              const metaParts = [hit.charter, hit.durationLabel !== "—" ? hit.durationLabel : ""].filter(Boolean);
              return (
                <li key={`${hit.md5}-${index}`}>
                  <button
                    type="button"
                    className="menu-hit-btn"
                    disabled={Boolean(busy)}
                    onClick={() => void load(hit)}
                  >
                    <AlbumCover src={hit.albumArtUrl} />
                    <span className="menu-hit-body">
                      <strong>{hit.title}</strong>
                      {hit.artist ? <span className="menu-hit-artist">{hit.artist}</span> : null}
                      {metaParts.length > 0 ? <span className="menu-hit-meta">{metaParts.join(" · ")}</span> : null}
                    </span>
                    <span className="menu-hit-action" aria-hidden="true">
                      {loadingThis ? "…" : "→"}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>

      <div className="menu-results-credit">
        <span>Catálogo de músicas por</span>
        <a href={ENCHOR_SITE} target="_blank" rel="noopener noreferrer">
          enchor.us ↗
        </a>
      </div>
    </aside>
  ) : null;

  return (
    <div className="menu-search">
      <div className="menu-search-row">
        <div className="menu-search-field">
          <svg
            className="menu-search-icon"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <line x1="16.5" y1="16.5" x2="21" y2="21" />
          </svg>
          <input
            type="text"
            value={query}
            placeholder="Buscar música (enchor.us)"
            aria-label="Buscar música no enchor.us"
            disabled={disabled || Boolean(busy)}
            onChange={(event) => {
              setQuery(event.target.value);
              setDownloadError("");
            }}
          />
          {query ? (
            <button
              type="button"
              className="menu-search-clear"
              aria-label="Limpar busca"
              onClick={clearSearch}
            >
              ✕
            </button>
          ) : null}
        </div>
        {trailing}
      </div>
      {resultsPanel ? (resultsHost ? createPortal(resultsPanel, resultsHost) : resultsPanel) : null}
    </div>
  );
}

function AlbumCover({ src, local = false }: { src: string | null; local?: boolean }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImg = Boolean(src) && failedSrc !== src;
  return (
    <span className={`menu-hit-cover${local ? " is-local" : ""}`} aria-hidden="true">
      {showImg ? (
        <img
          src={src!}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setFailedSrc(src)}
        />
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
