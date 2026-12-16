import { DIFFICULTY_LABELS, type Difficulty } from "../import/drumMap";
import type { ImportTrack } from "../import/session";
import type { ListenMode, MixRow } from "../audio/mixRows";
import type { TrackMix } from "../audio/trackMix";
import { TrackList } from "./TrackList";

const AUDIO_ACCEPT = ".mp3,.ogg,.opus,.wav,.flac,.m4a,audio/mpeg,audio/ogg,audio/wav";
const NUDGES = [-100, -10, 10, 100] as const;

export function MixerPanel({
  difficulties,
  difficulty,
  tracks,
  track,
  listenMode,
  listenOptions,
  rows,
  mix,
  guideNotice,
  separatePhase,
  separateDetail,
  separateHint,
  separateBlocked,
  canSeparate,
  backingName,
  audioOn,
  offsetMs,
  note,
  error,
  onDifficulty,
  onTrack,
  onListen,
  onMute,
  onSolo,
  onSeparate,
  onLoad,
  onShift,
  onOffset,
  onTest,
}: {
  difficulties: Difficulty[];
  difficulty: Difficulty;
  tracks: ImportTrack[];
  track: number;
  listenMode: ListenMode;
  listenOptions: { id: ListenMode; label: string }[];
  rows: MixRow[];
  mix: TrackMix;
  guideNotice: boolean;
  separatePhase: string;
  separateDetail: string;
  separateHint: string;
  separateBlocked: string;
  canSeparate: boolean;
  backingName: string;
  audioOn: boolean;
  offsetMs: number;
  note: string;
  error: string;
  onDifficulty: (id: Difficulty) => void;
  onTrack: (index: number) => void;
  onListen: (mode: ListenMode) => void;
  onMute: (id: string) => void;
  onSolo: (id: string) => void;
  onSeparate: () => void;
  onLoad: (file: File) => void;
  onShift: (delta: number) => void;
  onOffset: (ms: number) => void;
  onTest: () => void;
}) {
  const separating = separatePhase === "download" || separatePhase === "separate";
  const progress = separating ? separateDetail || "Separando a bateria…" : "";
  return (
    <div className="drawer-body" data-screen="mixer" aria-label="Mixer">
      <h2>Mixer</h2>
      {difficulties.length > 0 ? (
        <label className="slider-row">
          Dificuldade
          <select aria-label="Dificuldade" value={difficulty} onChange={(event) => onDifficulty(event.target.value as Difficulty)}>
            {difficulties.map((id) => (
              <option key={id} value={id}>{DIFFICULTY_LABELS[id]}</option>
            ))}
          </select>
        </label>
      ) : null}
      {tracks.length > 1 ? (
        <label className="slider-row">
          Faixa
          <select aria-label="Faixa" value={track} onChange={(event) => onTrack(Number(event.target.value))}>
            {tracks.map((item) => (
              <option key={item.index} value={item.index}>
                {item.name}
                {item.noteCount ? ` · ${item.noteCount}` : ""}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {listenOptions.length > 1 ? (
        <label className="slider-row">
          Áudio
          <select aria-label="Áudio" value={listenMode} onChange={(event) => onListen(event.target.value as ListenMode)}>
            {listenOptions.map((option) => (
              <option key={option.id} value={option.id}>{option.label}</option>
            ))}
          </select>
        </label>
      ) : null}
      <div className="choice-row">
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
        <button type="button" className="btn primary" disabled={!canSeparate || separating} onClick={onSeparate}>
          Separar bateria
        </button>
      </div>
      {backingName ? <p className="drawer-hint">{backingName}</p> : null}
      {separateBlocked ? <p className="drawer-hint" role="status">{separateBlocked}</p> : null}
      {separateHint ? <p className="drawer-hint" role="status">{separateHint}</p> : null}
      {error ? <p role="alert">{error}</p> : null}
      {rows.length === 0 ? <p className="drawer-hint">Nenhuma faixa ainda. Carregue um áudio ou um chart com outros instrumentos.</p> : null}
      {rows.length > 0 ? (
        <TrackList
          rows={rows}
          mix={mix}
          notice={guideNotice}
          progress={progress}
          blocked=""
          onMute={onMute}
          onSolo={onSolo}
          onSeparate={canSeparate && !separating ? onSeparate : undefined}
        />
      ) : null}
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
