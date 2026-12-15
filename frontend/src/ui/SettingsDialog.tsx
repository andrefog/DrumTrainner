import { START_MODES, type StartMode } from "../audio/leadIn";
import { COUNT_IN_LABEL, COUNT_IN_STYLES, type CountInStyle } from "../train/countIn";
import type { NoteStyle, LaneLayoutMode } from "../prefs/uiPrefs";
import { Modal } from "./Modal";

const STYLES: { id: NoteStyle; label: string }[] = [
  { id: "instruments", label: "Instrumentos" },
  { id: "shapes", label: "Formas" },
  { id: "notation", label: "Notação" },
];

export function SettingsDialog({
  hitSound,
  startMode,
  latency,
  zoom,
  laneLayout,
  noteStyle,
  colored,
  pro,
  countIn,
  countInAnimation,
  volume,
  onHitSound,
  onStartMode,
  onLatency,
  onZoom,
  onLaneLayout,
  onNoteStyle,
  onColored,
  onPro,
  onCountIn,
  onCountInAnimation,
  onVolume,
  onClose,
}: {
  hitSound: boolean;
  startMode: StartMode;
  latency: number;
  zoom: number;
  laneLayout: LaneLayoutMode;
  noteStyle: NoteStyle;
  colored: boolean;
  pro: boolean;
  countIn: CountInStyle;
  countInAnimation: boolean;
  volume: number;
  onHitSound: (on: boolean) => void;
  onStartMode: (mode: StartMode) => void;
  onLatency: (ms: number) => void;
  onZoom: (value: number) => void;
  onLaneLayout: (mode: LaneLayoutMode) => void;
  onNoteStyle: (style: NoteStyle) => void;
  onColored: (on: boolean) => void;
  onPro: (on: boolean) => void;
  onCountIn: (style: CountInStyle) => void;
  onCountInAnimation: (on: boolean) => void;
  onVolume: (value: number) => void;
  onClose: () => void;
}) {
  return (
    <Modal title="Configurações" onClose={onClose}>
      <div className="settings" data-screen="settings">
        <label className="touch-check">
          <input type="checkbox" checked={hitSound} onChange={(event) => onHitSound(event.target.checked)} />
          Som ao bater
        </label>
        <div className="choice-row" role="group" aria-label="Contagem">
          <span>Contagem</span>
          {COUNT_IN_STYLES.map((style) => (
            <button key={style} type="button" className={`choice${countIn === style ? " is-on" : ""}`} aria-pressed={countIn === style} onClick={() => onCountIn(style)}>
              {COUNT_IN_LABEL[style]}
            </button>
          ))}
        </div>
        <label className="touch-check">
          <input type="checkbox" checked={countInAnimation} onChange={(event) => onCountInAnimation(event.target.checked)} />
          Animação da contagem
        </label>
        <label className="touch-check">
          <input type="checkbox" checked={colored} onChange={(event) => onColored(event.target.checked)} />
          Notas coloridas
        </label>
        <label className="touch-check">
          <input type="checkbox" checked={pro} onChange={(event) => onPro(event.target.checked)} />
          Modo Pro
        </label>
        <label className="slider-row">
          Início
          <select aria-label="Início" value={startMode} onChange={(event) => onStartMode(event.target.value as StartMode)}>
            {START_MODES.map((item) => (
              <option key={item.id} value={item.id}>{item.label}</option>
            ))}
          </select>
        </label>
        <label className="slider-row">
          Volume
          <input type="range" min={0} max={100} aria-label="Volume" value={Math.round(volume * 100)} onChange={(event) => onVolume(Number(event.target.value) / 100)} />
        </label>
        <label className="slider-row">
          Latência
          <input type="range" min={-100} max={100} aria-label="Latência" value={latency} onChange={(event) => onLatency(Number(event.target.value))} />
          <span className="val">{latency}</span>
        </label>
        <label className="slider-row">
          Zoom
          <input type="range" min={0.8} max={2} step={0.1} aria-label="Zoom" value={zoom} onChange={(event) => onZoom(Number(event.target.value))} />
        </label>
        <div className="choice-row" role="group" aria-label="Pistas">
          <button type="button" className={`choice${laneLayout === "song" ? " is-on" : ""}`} aria-pressed={laneLayout === "song"} onClick={() => onLaneLayout("song")}>
            Só o que a música usa
          </button>
          <button type="button" className={`choice${laneLayout === "kit" ? " is-on" : ""}`} aria-pressed={laneLayout === "kit"} onClick={() => onLaneLayout("kit")}>
            Meu kit
          </button>
        </div>
        <div className="choice-row" role="group" aria-label="Estilo das notas">
          {STYLES.map((style) => (
            <button key={style.id} type="button" className={`choice${noteStyle === style.id ? " is-on" : ""}`} aria-pressed={noteStyle === style.id} onClick={() => onNoteStyle(style.id)}>
              {style.label}
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}
