import { useEffect } from "react";
import type { AudioDesk } from "../separate/AudioDesk";
import type { ReadySeparation } from "../separate/run";

type Props = {
  desk: AudioDesk;
  onChange: () => void;
  context: () => AudioContext;
  offsetMs: number;
  onOffset: (ms: number) => void;
  onFullMix: (on: boolean) => void;
  onAutoSync?: () => void;
  onReady: (result: ReadySeparation, keepFour: boolean) => void;
};

export function SeparatePanel({ desk, onChange, context, offsetMs, onOffset, onFullMix, onAutoSync, onReady }: Props) {
  useEffect(() => {
    desk.bind(() => onChange());
    void desk.refreshUsage();
    return () => desk.bind(() => {});
  }, [desk, onChange]);

  async function start() {
    const result = await desk.run(context());
    onChange();
    if (result) {
      onReady(result, desk.keepFour);
      void desk.refreshUsage();
    }
  }

  const busy = desk.phase === "download" || desk.phase === "separate";

  return (
    <div
      className="import-panel"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        const file = event.dataTransfer.files?.[0];
        if (file) desk.takeFile(file);
      }}
    >
      <p className="import-hint">
        Solte um mp3, wav, m4a ou flac. O HTDemucs separa a bateria aqui no navegador (modelo de cerca de 172 MB, baixado uma vez).
        Os pesos são da Meta, licença CC BY-NC 4.0 (uso não comercial). O áudio não é enviado a lugar nenhum.
      </p>
      {!desk.support.ok && <p className="import-error">{desk.support.blocked}</p>}
      {desk.support.note && <p className="import-hint">{desk.support.note}</p>}

      <div className="import-actions">
        <label className="btn">
          Escolher áudio
          <input
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.flac,.ogg,.opus"
            hidden
            disabled={!desk.support.ok || busy}
            onChange={(event) => {
              desk.takeFile(event.target.files?.[0] ?? null);
              event.target.value = "";
            }}
          />
        </label>
        <span className="import-hint">{desk.fileName || "Nenhum arquivo"}</span>
        <label className="import-hint">
          <input
            type="checkbox"
            checked={desk.keepFour}
            onChange={(event) => {
              desk.setKeepFour(event.target.checked);
              onChange();
            }}
          />{" "}
          Guardar as 4 faixas
        </label>
        <button type="button" className="btn primary" disabled={!desk.file || !desk.support.ok || busy} onClick={() => void start()}>
          Separar bateria
        </button>
        {onAutoSync && (
          <button type="button" className="btn" onClick={onAutoSync}>
            Auto-sincronizar
          </button>
        )}
        {busy && (
          <button type="button" className="btn" onClick={() => desk.cancel()}>
            Cancelar
          </button>
        )}
      </div>

      {(desk.detail || desk.backend) && (
        <p className="import-head">
          {desk.backend && <span className="import-kind">{desk.backend}</span>}
          <span>{desk.detail}</span>
        </p>
      )}
      {desk.phase === "error" && <p className="import-error">{desk.error}</p>}

      <div className="import-actions">
        <label>
          Offset
          <button type="button" className="btn tiny" onClick={() => onOffset(offsetMs - 10)}>-10</button>
          <button type="button" className="btn tiny" onClick={() => onOffset(offsetMs - 1)}>-1</button>
          <input
            type="number"
            value={offsetMs}
            onChange={(event) => {
              const ms = Math.round(Number(event.target.value));
              if (Number.isFinite(ms)) onOffset(ms);
            }}
          />
          <button type="button" className="btn tiny" onClick={() => onOffset(offsetMs + 1)}>+1</button>
          <button type="button" className="btn tiny" onClick={() => onOffset(offsetMs + 10)}>+10</button>
          ms
        </label>
        <label className="import-hint">
          <input
            type="checkbox"
            checked={desk.fullMix}
            onChange={(event) => onFullMix(event.target.checked)}
          />{" "}
          Mix completo
        </label>
      </div>
      <p className="import-hint">
        Offset positivo atrasa o chart em relação ao áudio. O volume da bateria fica no mixer.
      </p>

      <div className="import-actions">
        <span className="import-hint">{desk.usage}</span>
        <button
          type="button"
          className="btn"
          onClick={() => {
            void desk.clearCache().then(() => onChange());
          }}
        >
          Limpar cache
        </button>
      </div>
    </div>
  );
}
