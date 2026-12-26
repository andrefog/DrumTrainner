import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { hitTrace, type HitTraceSnapshot } from "../debug/hitTrace";
import { ClearIcon, CloseIcon, ExportIcon, RecordIcon, StopIcon } from "./toolIcons";

export function useHitTraceSnapshot(): HitTraceSnapshot {
  return useSyncExternalStore(hitTrace.subscribe, hitTrace.getSnapshot, hitTrace.getSnapshot);
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fallback below */
  }
  try {
    if (typeof document === "undefined") return false;
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    area.style.pointerEvents = "none";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

function downloadJsonFile(json: string) {
  if (typeof document === "undefined" || typeof URL === "undefined") return;
  const now = new Date();
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
    "-",
    String(now.getHours()).padStart(2, "0"),
    String(now.getMinutes()).padStart(2, "0"),
    String(now.getSeconds()).padStart(2, "0"),
  ].join("");
  const blob = new Blob([json], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `drumtrainner-trace-${stamp}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Dedicated Trace control block placed inside PlayTopBar right between
 * the transport group (Play/Stop/Loop) and the right tools block (Metronome/Hands/3D/2D/Sheet)
 * whenever Trace Mode is enabled.
 */
export function HitTraceTopBarBlock() {
  const snap = useHitTraceSnapshot();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  if (!snap.enabled) return null;

  const hasEvents = snap.eventCount > 0;

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(hitTrace.formatSummaryText());
    if (ok) setCopied(true);
  };

  return (
    <div
      className={`top-trace${snap.recording ? " is-recording" : ""}`}
      role="group"
      aria-label="Controles do modo Trace"
      data-screen="top-trace"
    >
      <span className="top-trace-tag" title="Eventos capturados no Trace">
        <span className="top-trace-dot" aria-hidden="true" />
        <span>Trace</span>
        <strong>{snap.eventCount}</strong>
      </span>
      <button
        type="button"
        className={`top-trace-btn${snap.recording ? " is-stop" : " is-rec"}`}
        aria-pressed={snap.recording}
        aria-label={snap.recording ? "Parar de gravar trace" : "Começar a gravar trace"}
        title={snap.recording ? "Parar de gravar trace" : "Começar a gravar trace"}
        onClick={() => hitTrace.toggle()}
      >
        {snap.recording ? <StopIcon /> : <RecordIcon />}
        <span>{snap.recording ? "Parar" : "Gravar"}</span>
      </button>
      <button
        type="button"
        className="top-trace-btn is-icon"
        disabled={!hasEvents}
        aria-label="Limpar trace"
        title="Limpar trace"
        onClick={() => hitTrace.clear()}
      >
        <ClearIcon />
      </button>
      <button
        type="button"
        className="top-trace-btn"
        disabled={!hasEvents}
        aria-label="Copiar resumo do trace"
        title="Copiar resumo do trace"
        onClick={() => void handleCopy()}
      >
        <span>{copied ? "Copiado!" : "Copiar"}</span>
      </button>
      <button
        type="button"
        className="top-trace-btn is-icon"
        disabled={!hasEvents}
        aria-label="Baixar JSON do trace"
        title="Baixar JSON do trace"
        onClick={() => downloadJsonFile(hitTrace.exportJson())}
      >
        <ExportIcon />
      </button>
      <button
        type="button"
        className="top-trace-btn is-icon is-close"
        aria-label="Desativar modo Trace"
        title="Desativar modo Trace"
        onClick={() => hitTrace.setEnabled(false)}
      >
        <CloseIcon />
      </button>
    </div>
  );
}

/**
 * Compact MIDI -> Filter -> Judgment trace controls rendered inside Dispositivo -> MIDI.
 */
export function HitTraceMidiSection() {
  const snap = useHitTraceSnapshot();
  const [notice, setNotice] = useState<string>("");

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 2600);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const handleCopy = useCallback(async () => {
    const ok = await copyTextToClipboard(hitTrace.formatSummaryText());
    setNotice(ok ? "Resumo copiado!" : "Não foi possível copiar automaticamente.");
  }, []);

  const handleDownload = useCallback(() => {
    downloadJsonFile(hitTrace.exportJson());
    setNotice("Arquivo JSON baixado.");
  }, []);

  const hasEvents = snap.eventCount > 0;
  const blockedTotal =
    snap.counters.blockedMinVelocity +
    snap.counters.blockedCrosstalk +
    snap.counters.blockedDebounce +
    snap.counters.blockedUnmapped +
    snap.counters.blockedDisabledPiece;

  return (
    <section className="gset-card gset-trace-card" data-trace-controls="1">
      <div className="gset-card-head">
        <div>
          <h3 className="gset-card-title">Gravador de Trace MIDI</h3>
          <p className="gset-card-sub">
            Captura entrada bruta, filtros e julgamento (últimos {snap.capacity} eventos) para diagnosticar
            duplas/trios no tablet.
          </p>
        </div>
        <span
          className={`gset-trace-badge${snap.recording ? " is-live" : ""}`}
          role="status"
          aria-live="polite"
        >
          <span className="gset-trace-dot" aria-hidden="true" />
          {snap.recording ? `Gravando · ${snap.eventCount}` : `${snap.eventCount} eventos`}
        </span>
      </div>

      <label className="gset-toggle">
        <input
          type="checkbox"
          aria-label="Ativar modo Trace na barra de jogo"
          checked={snap.enabled}
          onChange={(event) => hitTrace.setEnabled(event.target.checked)}
        />
        <span>
          <strong>Ativar modo Trace na barra de jogo</strong>
          <small>Exibe os botões de Gravar, Parar, Limpar e Copiar diretamente no topo da tela principal.</small>
        </span>
      </label>

      <label className="gset-toggle">
        <input
          type="checkbox"
          aria-label="Gravar apenas tocando"
          checked={snap.recordOnlyWhilePlaying}
          onChange={(event) => hitTrace.setRecordOnlyWhilePlaying(event.target.checked)}
        />
        <span>
          <strong>Gravar apenas tocando</strong>
          <small>
            Ignora batidas fora do Play para que testes antes ou depois da música não sobrescrevam o trace.
          </small>
        </span>
      </label>

      {hasEvents || snap.counters.cc4Count > 0 || snap.counters.otherMidiCount > 0 ? (
        <div className="gset-trace-stats">
          <span>Inputs: <strong>{snap.counters.totalInputs}</strong></span>
          <span>Bloqueados: <strong>{blockedTotal}</strong></span>
          <span>Misses: <strong>{snap.counters.notesMissed}</strong></span>
          {snap.counters.crosstalkBypassed > 0 ? (
            <span>Protegidos (acorde): <strong>{snap.counters.crosstalkBypassed}</strong></span>
          ) : null}
          {snap.counters.cc4Count > 0 ? (
            <span>CC4 pedal: <strong>{snap.counters.cc4Count}</strong></span>
          ) : null}
        </div>
      ) : null}

      <div className="gset-trace-actions">
        <button
          type="button"
          className={`gset-btn${snap.recording ? " is-danger" : " is-accent"}`}
          aria-pressed={snap.recording}
          onClick={() => hitTrace.toggle()}
        >
          {snap.recording ? "Parar trace" : "Iniciar trace"}
        </button>
        <button
          type="button"
          className="gset-btn"
          disabled={!hasEvents}
          onClick={() => void handleCopy()}
        >
          Copiar resumo
        </button>
        <button
          type="button"
          className="gset-btn"
          disabled={!hasEvents}
          onClick={handleDownload}
        >
          Baixar JSON
        </button>
        <button
          type="button"
          className="gset-btn"
          disabled={!hasEvents}
          onClick={() => {
            hitTrace.clear();
            setNotice("Trace limpo.");
          }}
        >
          Limpar
        </button>
      </div>

      {notice ? (
        <p className="gset-trace-notice" role="status" aria-live="polite">
          {notice}
        </p>
      ) : null}
    </section>
  );
}

/**
 * Discrete floating pill used only in full-screen sub-modes (Learn / WaitMode) where PlayTopBar is hidden.
 */
export function HitTraceFloatingPill({ hidden = false }: { hidden?: boolean }) {
  const snap = useHitTraceSnapshot();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  if (hidden || !snap.enabled) {
    return null;
  }

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(hitTrace.formatSummaryText());
    if (ok) setCopied(true);
  };

  return (
    <div
      className={`hit-trace-pill${snap.recording ? " is-recording" : " is-paused"}`}
      role="region"
      aria-label="Controles do modo Trace ativo"
      data-trace-pill="1"
    >
      <span className="hit-trace-pill-status">
        <span className="hit-trace-pill-dot" aria-hidden="true" />
        <span>
          {snap.recording ? "Trace" : "Trace pronto"} · <strong>{snap.eventCount}</strong>
        </span>
      </span>
      <button
        type="button"
        className={`hit-trace-pill-btn${snap.recording ? " is-stop" : " is-rec"}`}
        aria-label={snap.recording ? "Parar de gravar trace" : "Começar a gravar trace"}
        title={snap.recording ? "Parar de gravar trace" : "Começar a gravar trace"}
        onClick={() => hitTrace.toggle()}
      >
        {snap.recording ? "Parar" : "Gravar"}
      </button>
      <button
        type="button"
        className="hit-trace-pill-btn"
        disabled={snap.eventCount === 0}
        aria-label="Limpar trace"
        title="Limpar trace"
        onClick={() => hitTrace.clear()}
      >
        Limpar
      </button>
      <button
        type="button"
        className="hit-trace-pill-btn"
        disabled={snap.eventCount === 0}
        aria-label="Copiar resumo do trace"
        title="Copiar resumo do trace"
        onClick={() => void handleCopy()}
      >
        {copied ? "Copiado!" : "Copiar"}
      </button>
      <button
        type="button"
        className="hit-trace-pill-btn"
        disabled={snap.eventCount === 0}
        aria-label="Baixar JSON do trace"
        title="Baixar JSON do trace"
        onClick={() => downloadJsonFile(hitTrace.exportJson())}
      >
        JSON
      </button>
      <button
        type="button"
        className="hit-trace-pill-btn is-close"
        aria-label="Desativar modo Trace"
        title="Desativar modo Trace"
        onClick={() => hitTrace.setEnabled(false)}
      >
        ×
      </button>
    </div>
  );
}
