import type { BandChoice, MixRoute } from "../audio/mixRouting";
import type { StemId } from "../types/score";

const AUDIO_ACCEPT = ".mp3,.ogg,.opus,.wav,.flac,.m4a,audio/mpeg,audio/ogg,audio/wav";
const NUDGES = [-100, -10, 10, 100] as const;

export function MixerPanel({
  choices,
  route,
  solo,
  backingName,
  audioOn,
  offsetMs,
  note,
  error,
  onLoad,
  onMute,
  onSolo,
  onShift,
  onOffset,
  onTest,
}: {
  choices: BandChoice[];
  route: MixRoute;
  solo: StemId | null;
  backingName: string;
  audioOn: boolean;
  offsetMs: number;
  note: string;
  error: string;
  onLoad: (file: File) => void;
  onMute: (id: BandChoice["id"], on: boolean) => void;
  onSolo: (id: StemId) => void;
  onShift: (delta: number) => void;
  onOffset: (ms: number) => void;
  onTest: () => void;
}) {
  return (
    <div className="drawer-body" data-screen="mixer" aria-label="Mixer">
      <h2>Mixer</h2>
      <label className="btn">
        Carregar áudio
        <input
          type="file"
          hidden
          accept={AUDIO_ACCEPT}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) onLoad(file);
          }}
        />
      </label>
      {error ? <p role="alert">{error}</p> : null}
      {choices.length === 0 ? <p className="drawer-hint">Nenhuma faixa ainda. Carregue um mp3 ou ogg.</p> : null}
      <ul className="mix-tracks">
        {choices.map((choice) => (
          <li key={choice.id}>
            <span>{choice.id === "other" && backingName ? backingName : choice.label}</span>
            <label className="touch-check">
              <input type="checkbox" checked={!route.band[choice.id]} onChange={(event) => onMute(choice.id, event.target.checked)} />
              Mudo
            </label>
            <button type="button" className={`btn tiny${solo === choice.id ? " active-mode" : ""}`} onClick={() => onSolo(choice.id)}>
              Solo
            </button>
          </li>
        ))}
      </ul>
      {audioOn ? (
        <div className="sync-box">
          <h3>Sincronizar áudio</h3>
          <p className="drawer-hint">Arraste até a batida coincidir com a partitura. Testar toca do início.</p>
          <label className="slider-row">
            Deslocamento
            <input type="range" min={-2000} max={2000} step={1} aria-label="Deslocamento do áudio" value={Math.max(-2000, Math.min(2000, offsetMs))} onChange={(event) => onOffset(Number(event.target.value))} />
            <span className="val">{offsetMs} ms</span>
          </label>
          <div className="choice-row">
            {NUDGES.map((delta) => (
              <button key={delta} type="button" className="btn tiny" onClick={() => onShift(delta)}>
                {delta > 0 ? `+${delta}` : delta} ms
              </button>
            ))}
            <button type="button" className="btn tiny" onClick={onTest}>Testar</button>
          </div>
          {note ? <p className="drawer-hint">{note}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
