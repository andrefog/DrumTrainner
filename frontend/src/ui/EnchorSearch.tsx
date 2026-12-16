import { useEffect, useRef, useState } from "react";
import { downloadChart, EnchorError, isAbortError, probeSeparateStems } from "../enchor/client";
import { ENCHOR_EMPTY } from "../enchor/copy";
import { searchRankedDrumCharts } from "../enchor/ranked";
import { sngFileName, type DrumChartHit } from "../enchor/map";
import type { NamedBytes } from "../import/bytes";

type StemFlag = "pending" | "separate" | "mix" | "unknown";

type Props = {
  disabled?: boolean;
  onPackage: (file: NamedBytes) => void;
};

const STEM_LABEL: Record<StemFlag, string> = {
  pending: "Verificando faixas…",
  separate: "Faixas separadas",
  mix: "Mix estéreo",
  unknown: "Faixas no .sng",
};

export function EnchorSearch({ disabled, onPackage }: Props) {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<DrumChartHit[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [errorLink, setErrorLink] = useState<string | null>(null);
  const [busyMd5, setBusyMd5] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [canMore, setCanMore] = useState(false);
  const [stems, setStems] = useState<Record<string, StemFlag>>({});
  const probed = useRef(new Set<string>());
  const alive = useRef(true);
  const searchAbort = useRef<AbortController | null>(null);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      searchAbort.current?.abort();
    };
  }, []);

  useEffect(() => {
    const pending = hits.filter((hit) => !probed.current.has(hit.md5));
    if (!pending.length) return;
    for (const hit of pending) probed.current.add(hit.md5);
    setStems((current) => {
      const next = { ...current };
      for (const hit of pending) next[hit.md5] = "pending";
      return next;
    });
    void runProbes(pending, () => !alive.current, (md5, flag) => {
      setStems((current) => ({ ...current, [md5]: flag }));
    });
  }, [hits]);

  async function runSearch(nextPage: number) {
    const text = query.trim();
    if (!text) {
      setError("Digite o nome da música, o artista ou o charter.");
      return;
    }
    searchAbort.current?.abort();
    const ctrl = new AbortController();
    searchAbort.current = ctrl;
    setSearching(true);
    setError("");
    setErrorLink(null);
    try {
      const result = await searchRankedDrumCharts(text, nextPage, fetch, ctrl.signal);
      if (ctrl.signal.aborted) return;
      setPage(nextPage);
      setTotal(result.total);
      setHits((current) => (nextPage === 1 ? result.hits : mergeHits(current, result.hits)));
      setCanMore(result.hasMore);
      if (nextPage === 1 && result.hits.length === 0) setError(ENCHOR_EMPTY);
    } catch (err) {
      if (ctrl.signal.aborted || isAbortError(err)) return;
      setError(err instanceof Error ? err.message : "Não foi possível buscar no Enchor.");
      setErrorLink(err instanceof EnchorError ? err.directUrl : null);
    } finally {
      if (searchAbort.current === ctrl) setSearching(false);
    }
  }

  async function loadHit(hit: DrumChartHit) {
    if (busyMd5) return;
    setBusyMd5(hit.md5);
    setProgress(null);
    setError("");
    setErrorLink(null);
    try {
      const data = await downloadChart(hit, ({ loaded, total: size }) => {
        setProgress(size ? loaded / size : null);
      });
      onPackage({ name: sngFileName(hit), data });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setError(err instanceof Error ? err.message : "Não foi possível baixar o chart.");
      setErrorLink(err instanceof EnchorError ? err.directUrl : hit.downloadUrl);
    } finally {
      setBusyMd5("");
      setProgress(null);
    }
  }

  return (
    <div className="enchor">
      <p className="import-hint">
        Busca charts de bateria no Chorus Encore. A busca vale para música, artista ou charter.
      </p>
      <form
        className="import-actions"
        onSubmit={(event) => {
          event.preventDefault();
          void runSearch(1);
        }}
      >
        <input
          type="search"
          value={query}
          placeholder="Música, artista ou charter"
          aria-label="Música, artista ou charter"
          disabled={disabled || searching || Boolean(busyMd5)}
          onChange={(event) => setQuery(event.target.value)}
        />
        <button type="submit" className="btn primary" disabled={disabled || searching || Boolean(busyMd5)}>
          {searching && hits.length === 0 ? "Buscando…" : "Buscar"}
        </button>
      </form>

      {error && (
        <p className="import-error">
          {error}{" "}
          {errorLink && (
            <a href={errorLink} download>
              Baixar .sng
            </a>
          )}
        </p>
      )}

      {hits.length > 0 && (
        <p className="import-hint">
          {hits.length} de {total} charts de bateria
        </p>
      )}

      <ul className="enchor-list">
        {hits.map((hit) => (
          <li key={hit.md5} className="enchor-card">
            <div className="enchor-title">
              <strong>{hit.title}</strong>
              {hit.artist ? <span> · {hit.artist}</span> : null}
            </div>
            <div className="enchor-meta">
              {hit.charter ? <span>Charter: {hit.charter}</span> : <span>Charter não informado</span>}
              <span>{hit.durationLabel}</span>
              <span className={`enchor-stem enchor-stem-${stems[hit.md5] ?? "pending"}`}>
                {STEM_LABEL[stems[hit.md5] ?? "pending"]}
              </span>
            </div>
            {hit.difficulties.length > 0 && (
              <div className="enchor-badges">
                {hit.difficulties.map((item) => (
                  <span key={item.id} className="import-kind">
                    {item.label}
                  </span>
                ))}
              </div>
            )}
            <div className="enchor-actions">
              <button
                type="button"
                className="btn primary"
                disabled={disabled || Boolean(busyMd5)}
                onClick={() => void loadHit(hit)}
              >
                {busyMd5 === hit.md5 ? progressLabel(progress) : "Carregar no DrumTrainner"}
              </button>
              <a className="btn" href={hit.downloadUrl} download>
                Baixar .sng
              </a>
              <a className="btn" href={hit.pageUrl} target="_blank" rel="noreferrer">
                Abrir no Enchor
              </a>
            </div>
            {busyMd5 === hit.md5 && progress != null && (
              <div className="enchor-progress" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
                <span style={{ width: `${Math.round(progress * 100)}%` }} />
              </div>
            )}
          </li>
        ))}
      </ul>

      {canMore && (
        <button type="button" className="btn" disabled={Boolean(busyMd5) || searching} onClick={() => void runSearch(page + 1)}>
          {searching ? "Carregando…" : "Carregar mais"}
        </button>
      )}
    </div>
  );
}

function progressLabel(progress: number | null): string {
  if (progress == null) return "Baixando…";
  return `Baixando… ${Math.round(progress * 100)}%`;
}

function mergeHits(current: DrumChartHit[], next: DrumChartHit[]): DrumChartHit[] {
  const seen = new Set(current.map((hit) => hit.md5));
  const extra = next.filter((hit) => !seen.has(hit.md5));
  return extra.length ? [...current, ...extra] : current;
}

async function runProbes(
  hits: DrumChartHit[],
  cancelled: () => boolean,
  publish: (md5: string, flag: Exclude<StemFlag, "pending">) => void,
) {
  let index = 0;
  async function worker() {
    while (index < hits.length) {
      const hit = hits[index];
      index += 1;
      if (!hit || cancelled()) return;
      const flag = await probeSeparateStems(hit);
      if (cancelled()) return;
      publish(hit.md5, flag == null ? "unknown" : flag ? "separate" : "mix");
    }
  }
  const width = Math.min(3, hits.length);
  await Promise.all(Array.from({ length: width }, () => worker()));
}
