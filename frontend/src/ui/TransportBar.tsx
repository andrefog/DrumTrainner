import { feltBpm, tempoBounds, tempoFromFelt } from "../train/tempoControl";
import { toggleLoop, type LoopMarks } from "../train/loop";
import { GuideIcon, HeadphonesIcon, LoopIcon, MetronomeIcon } from "./transportIcons";

export function TransportBar({
  loop,
  loopError,
  baseBpm,
  freeBpm,
  rate,
  hasAudio,
  metronome,
  guide,
  showTracks,
  tracksOpen,
  onLoop,
  onTempo,
  onMetronome,
  onGuide,
  onTracks,
}: {
  loop: LoopMarks;
  loopError: string;
  baseBpm: number;
  freeBpm: number;
  rate: number;
  hasAudio: boolean;
  metronome: boolean;
  guide: boolean;
  showTracks: boolean;
  tracksOpen: boolean;
  onLoop: (marks: LoopMarks, error: string) => void;
  onTempo: (bpm: number, rate: number) => void;
  onMetronome: (on: boolean) => void;
  onGuide: (on: boolean) => void;
  onTracks: () => void;
}) {
  const felt = feltBpm(baseBpm, rate, hasAudio, freeBpm);
  const bounds = tempoBounds(hasAudio ? baseBpm : freeBpm, hasAudio);
  return (
    <div className="transport" role="group" aria-label="Andamento">
      <button
        type="button"
        className={`round-btn${loop.enabled ? " is-on" : ""}`}
        aria-label="Loop"
        title="Loop"
        aria-pressed={loop.enabled}
        onClick={() => {
          const result = toggleLoop(loop);
          onLoop(result.marks, result.error ?? "");
        }}
      >
        <LoopIcon />
      </button>
      <label className="slider-row transport-bpm">
        BPM
        <input
          type="range"
          min={bounds.min}
          max={bounds.max}
          aria-label="BPM"
          value={Math.min(bounds.max, Math.max(bounds.min, felt))}
          onChange={(event) => {
            const next = tempoFromFelt(baseBpm, Number(event.target.value), hasAudio);
            onTempo(next.bpm, next.rate);
          }}
        />
        <span className="val">{felt}</span>
      </label>
      <button type="button" className={`round-btn${metronome ? " is-on" : ""}`} aria-label="Metrônomo" title="Metrônomo" aria-pressed={metronome} onClick={() => onMetronome(!metronome)}>
        <MetronomeIcon />
      </button>
      <button type="button" className={`round-btn${guide ? " is-on" : ""}`} aria-label="Ouvir guia" title="Ouvir guia" aria-pressed={guide} onClick={() => onGuide(!guide)}>
        <GuideIcon />
      </button>
      {showTracks ? (
        <button
          type="button"
          className={`round-btn${tracksOpen ? " is-on" : ""}`}
          aria-label="Faixas da música"
          title="Faixas da música"
          aria-pressed={tracksOpen}
          aria-expanded={tracksOpen}
          onClick={onTracks}
        >
          <HeadphonesIcon />
        </button>
      ) : null}
      {loopError ? <span className="transport-error">{loopError}</span> : null}
    </div>
  );
}
