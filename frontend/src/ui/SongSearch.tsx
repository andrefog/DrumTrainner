import { useEffect, useState, type ReactNode } from "react";
import { editedLabel, matchingLocalCharts, type LocalChart } from "../charts/library";
import { downloadChart, EnchorError, searchDrumCharts } from "../enchor/client";
import { sngFileName, type DrumChartHit } from "../enchor/map";
import type { NamedBytes } from "../import/bytes";
import { rankTitles } from "../search/titleMatch";
import type { Song } from "../song/types";

export function SongSearch({
  disabled,
  local,
  onPick,
  onOpenLocal,
  onRenameLocal,
  onRemoveLocal,
  trailing,
}: {
  disabled?: boolean;
  local: readonly LocalChart[];
  onPick: (file: NamedBytes) => void;
  onOpenLocal: (song: Song) => void;
  onRenameLocal: (id: string, label: string) => void;
  onRemoveLocal: (id: string) => void;
  /** Optional sibling button placed on the right of the search input (e.g. Arquivo). */
  trailing?: ReactNode;
}) {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<DrumChartHit[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");

  useEffect(() => {
    const text = query.trim();
    if (!text) return;
    let alive = true;
    const handle = window.setTimeout(() => {
      void searchDrumCharts(text, 1)
        .then((result) => {
          if (!alive) return;
          const ranked = rankTitles(text, result.hits);
          const seen = new Set<string>();
          const unique = ranked.filter((hit) => {
            if (seen.has(hit.md5)) return false;
            seen.add(hit.md5);
            return true;
          });
          setHits(unique);
          setError(unique.length ? "" : "Nenhuma música com esse começo.");
        })
        .catch((err: unknown) => {
          if (!alive) return;
          setHits([]);
          setError(err instanceof Error ? err.message : "Não foi possível buscar.");
        });
    }, 280);
    return () => {
      alive = false;
      window.clearTimeout(handle);
    };
  }, [query]);

  async function load(hit: DrumChartHit) {
    setBusy(hit.md5);
    setError("");
    try {
      const data = await downloadChart(hit, () => {});
      onPick({ name: sngFileName(hit), data });
    } catch (err) {
      const link = err instanceof EnchorError ? err.directUrl : hit.downloadUrl;
      setError(err instanceof Error ? err.message : "Não foi possível baixar.");
      if (link) setError((current) => `${current} ${link}`);
    } finally {
      setBusy("");
    }
  }

  const visible = query.trim() ? hits : [];
  const edited = query.trim() ? matchingLocalCharts(query, local) : [];
  const message = query.trim() && !visible.length && !edited.length ? error : "";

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
            placeholder="Buscar música"
            aria-label="Buscar música"
            disabled={disabled || Boolean(busy)}
            onChange={(event) => setQuery(event.target.value)}
          />
          {query ? (
            <button
              type="button"
              className="menu-search-clear"
              aria-label="Limpar busca"
              onClick={() => {
                setQuery("");
                setHits([]);
                setError("");
              }}
            >
              ✕
            </button>
          ) : null}
        </div>
        {trailing}
      </div>
      {message ? <p className="menu-error" role="alert">{message}</p> : null}
      {edited.length > 0 || visible.length > 0 ? (
        <ul className="menu-hits">
          {edited.map((chart) => (
            <li key={chart.id} data-edited="yes">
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
                <button type="button" disabled={Boolean(busy)} onClick={() => onOpenLocal(chart.song)}>
                  <strong>{editedLabel(chart)}</strong>
                  {chart.artist ? <span>{chart.artist}</span> : null}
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
          {visible.map((hit, index) => (
            <li key={`${hit.md5}-${index}`}>
              <button type="button" disabled={Boolean(busy)} onClick={() => void load(hit)}>
                <strong>{hit.title}</strong>
                {hit.artist ? <span>{hit.artist}</span> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
