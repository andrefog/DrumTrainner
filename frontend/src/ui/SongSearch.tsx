import { useEffect, useState } from "react";
import { editedLabel, matchingLocalCharts, type LocalChart } from "../charts/library";
import { downloadChart, EnchorError, isAbortError } from "../enchor/client";
import { searchRankedDrumCharts } from "../enchor/ranked";
import { sngFileName, type DrumChartHit } from "../enchor/map";
import type { NamedBytes } from "../import/bytes";
import type { Song } from "../song/types";
import { songSearchNotes, type EnchorSearchStatus } from "./songSearchNotes";

export function SongSearch({
  disabled,
  local,
  onPick,
  onOpenLocal,
  onRenameLocal,
  onRemoveLocal,
}: {
  disabled?: boolean;
  local: readonly LocalChart[];
  onPick: (file: NamedBytes) => void;
  onOpenLocal: (song: Song) => void;
  onRenameLocal: (id: string, label: string) => void;
  onRemoveLocal: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<DrumChartHit[]>([]);
  const [status, setStatus] = useState<EnchorSearchStatus>("idle");
  const [searchError, setSearchError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState("");
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");

  useEffect(() => {
    const text = query.trim();
    if (!text) return;
    const ctrl = new AbortController();
    const handle = window.setTimeout(() => {
      setStatus("loading");
      setSearchError("");
      void searchRankedDrumCharts(text, 1, fetch, ctrl.signal)
        .then((result) => {
          if (ctrl.signal.aborted) return;
          setHits(result.hits);
          setStatus("ready");
        })
        .catch((err: unknown) => {
          if (ctrl.signal.aborted || isAbortError(err)) return;
          setHits([]);
          setStatus("error");
          setSearchError(err instanceof Error ? err.message : "Não foi possível buscar.");
        });
    }, 280);
    return () => {
      ctrl.abort();
      window.clearTimeout(handle);
    };
  }, [query]);

  async function load(hit: DrumChartHit) {
    setBusy(hit.md5);
    setLoadError("");
    try {
      const data = await downloadChart(hit, () => {});
      onPick({ name: sngFileName(hit), data });
    } catch (err) {
      const link = err instanceof EnchorError ? err.directUrl : hit.downloadUrl;
      const message = err instanceof Error ? err.message : "Não foi possível baixar.";
      setLoadError(link ? `${message} ${link}` : message);
    } finally {
      setBusy("");
    }
  }

  const trimmed = query.trim();
  const visible = trimmed ? hits : [];
  const edited = trimmed ? matchingLocalCharts(query, local) : [];
  const notes = songSearchNotes({
    query,
    localCount: edited.length,
    enchorStatus: trimmed ? status : "idle",
    enchorCount: visible.length,
    enchorError: trimmed ? searchError : "",
  });

  return (
    <div className="menu-search">
      <input
        type="search"
        value={query}
        placeholder="Buscar música"
        aria-label="Buscar música"
        disabled={disabled || Boolean(busy)}
        onChange={(event) => setQuery(event.target.value)}
      />
      {notes.local ? <p className="menu-note">{notes.local}</p> : null}
      {notes.enchor ? <p className={status === "error" ? "menu-error" : "menu-note"} role={status === "error" ? "alert" : undefined}>{notes.enchor}</p> : null}
      {loadError ? <p className="menu-error" role="alert">{loadError}</p> : null}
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
    </div>
  );
}
