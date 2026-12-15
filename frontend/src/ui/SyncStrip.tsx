const NUDGES = [
  [-1000, "−1 s"],
  [-100, "−100 ms"],
  [-10, "−10 ms"],
  [10, "+10 ms"],
  [100, "+100 ms"],
  [1000, "+1 s"],
] as const;

export function SyncStrip({
  offsetMs,
  enabled,
  note,
  onShift,
  onCommit,
  onReset,
  onTap,
  onAuto,
}: {
  offsetMs: number;
  enabled: boolean;
  note: string;
  onShift: (delta: number) => void;
  onCommit: (ms: number) => void;
  onReset: () => void;
  onTap: () => void;
  onAuto: () => void;
}) {
  const span = Math.max(15000, Math.abs(offsetMs));
  return (
    <div className="syncbar" aria-label="Sincronização">
      <strong>Sincronização</strong>
      {NUDGES.slice(0, 3).map(([delta, label]) => (
        <button key={delta} type="button" className="btn tiny" disabled={!enabled} onClick={() => onShift(delta)}>
          {label}
        </button>
      ))}
      <input
        type="number"
        aria-label="Offset em milissegundos"
        value={offsetMs}
        disabled={!enabled}
        onChange={(event) => {
          const ms = Math.round(Number(event.target.value));
          if (Number.isFinite(ms)) onCommit(ms);
        }}
      />
      <span>ms</span>
      {NUDGES.slice(3).map(([delta, label]) => (
        <button key={delta} type="button" className="btn tiny" disabled={!enabled} onClick={() => onShift(delta)}>
          {label}
        </button>
      ))}
      <input
        type="range"
        min={-span}
        max={span}
        step={1}
        value={Math.max(-span, Math.min(span, offsetMs))}
        disabled={!enabled}
        aria-label="Ajuste do offset"
        onChange={(event) => onCommit(Number(event.target.value))}
      />
      <button type="button" className="btn tiny" disabled={!enabled} onClick={onReset}>
        Zerar (0 ms)
      </button>
      <button
        type="button"
        className="btn tiny"
        disabled={!enabled}
        title="Com o áudio tocando, clique no instante exato em que você ouve a primeira batida da bateria. O chart encosta nesse ponto."
        onClick={onTap}
      >
        1ª batida aqui
      </button>
      <button type="button" className="btn tiny" disabled={!enabled} onClick={onAuto}>
        Auto-sincronizar
      </button>
      {note ? <span className="sync-note">{note}</span> : null}
    </div>
  );
}
