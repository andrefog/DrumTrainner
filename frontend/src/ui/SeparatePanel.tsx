import { useEffect, useState } from "react";
import { formatBytes, formatEta, etaMs } from "../separate/progress";
import { clearLocalCache, localCacheUsage, separateFile } from "../separate/run";
import { separationSupport } from "../separate/support";
import type { ReadySeparation } from "../separate/run";

type Props = {
  context: () => AudioContext;
  onReady: (result: ReadySeparation, keepFour: boolean) => void;
};

type Phase = "idle" | "download" | "separate" | "done" | "error";

export function SeparatePanel({ context, onReady }: Props) {
  const support = separationSupport({
    wasm: typeof WebAssembly === "object",
    isolated: typeof crossOriginIsolated === "boolean" ? crossOriginIsolated : false,
    gpu: typeof navigator !== "undefined" && "gpu" in navigator,
  });
  const [file, setFile] = useState<File | null>(null);
  const [keepFour, setKeepFour] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [detail, setDetail] = useState("");
  const [backend, setBackend] = useState("");
  const [error, setError] = useState("");
  const [usage, setUsage] = useState("Cache: calculando…");
  const [cancel, setCancel] = useState<(() => void) | null>(null);

  useEffect(() => {
    void refreshUsage(setUsage);
  }, []);

  async function start() {
    if (!file || !support.ok) return;
    setError("");
    setPhase("download");
    setDetail("Preparando o áudio…");
    const started = performance.now();
    try {
      const job = await separateFile({
        file,
        context: context(),
        keepFour,
        handlers: {
          onDownload: (loaded, total) => {
            setPhase("download");
            const pct = total > 0 ? Math.round((loaded / total) * 100) : 0;
            const eta = formatEta(etaMs(performance.now() - started, total > 0 ? loaded / total : 0));
            setDetail(`Baixando o modelo (${formatBytes(loaded)}${total ? ` / ${formatBytes(total)}` : ""}) ${pct ? `${pct}%` : ""} ${eta}`.trim());
          },
          onBackend: (kind, threads) => {
            setBackend(kind === "webgpu" ? "WebGPU" : `CPU (WASM, ${threads} núcleo${threads > 1 ? "s" : ""})`);
          },
          onProgress: (progress, current, total) => {
            setPhase("separate");
            const eta = formatEta(etaMs(performance.now() - started, progress));
            setDetail(`Separando… segmento ${current}/${Math.max(total, 1)} ${eta}`.trim());
          },
        },
      });
      setCancel(() => job.cancel);
      const result = await job.done;
      setCancel(null);
      setPhase("done");
      setBackend(result.fromCache ? "Cache local" : result.backend === "webgpu" ? "WebGPU" : "CPU (WASM)");
      setDetail(result.fromCache ? "Faixas reaproveitadas do cache. Nada foi separado de novo." : "Separação pronta. O áudio não saiu deste navegador.");
      onReady(result, keepFour);
      await refreshUsage(setUsage);
    } catch (caught) {
      setCancel(null);
      setPhase("error");
      setError(caught instanceof Error ? caught.message : "Falha na separação.");
    }
  }

  return (
    <div className="import-panel">
      <p className="import-hint">
        Solte um mp3, wav, m4a ou flac. O HTDemucs separa a bateria aqui no navegador (modelo ~172 MB, baixado uma vez).
        Os pesos são da Meta, licença CC BY-NC 4.0 (uso não comercial). O áudio não é enviado a lugar nenhum.
      </p>
      {!support.ok && <p className="import-error">{support.blocked}</p>}
      {support.note && <p className="import-hint">{support.note}</p>}

      <div className="import-actions">
        <label className="btn">
          Áudio para separar
          <input
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.flac,.ogg"
            hidden
            disabled={!support.ok || phase === "download" || phase === "separate"}
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
              event.target.value = "";
            }}
          />
        </label>
        <span className="import-hint">{file ? file.name : "Nenhum arquivo"}</span>
        <label className="import-hint">
          <input
            type="checkbox"
            checked={keepFour}
            onChange={(event) => setKeepFour(event.target.checked)}
          />{" "}
          Guardar as 4 faixas
        </label>
        <button type="button" className="btn primary" disabled={!file || !support.ok || phase === "download" || phase === "separate"} onClick={() => void start()}>
          Separar bateria
        </button>
        {cancel && (
          <button
            type="button"
            className="btn"
            onClick={() => {
              cancel();
              setCancel(null);
              setPhase("idle");
              setDetail("Separação cancelada.");
            }}
          >
            Cancelar
          </button>
        )}
      </div>

      {(detail || backend) && (
        <p className="import-head">
          {backend && <span className="import-kind">{backend}</span>}
          <span>{detail}</span>
        </p>
      )}
      {phase === "error" && <p className="import-error">{error}</p>}

      <div className="import-actions">
        <span className="import-hint">{usage}</span>
        <button
          type="button"
          className="btn"
          onClick={() => {
            void clearLocalCache().then(() => refreshUsage(setUsage));
          }}
        >
          Limpar cache
        </button>
      </div>
    </div>
  );
}

async function refreshUsage(setUsage: (text: string) => void) {
  const usage = await localCacheUsage();
  setUsage(
    `Cache: modelo ${formatBytes(usage.modelBytes)} · faixas ${formatBytes(usage.stemBytes)} (${usage.songs} áudio${usage.songs === 1 ? "" : "s"})`,
  );
}
