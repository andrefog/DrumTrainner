import { feltBpm, tempoBounds, tempoFromFelt } from "../train/tempoControl";
import { toggleLoop, type LoopMarks } from "../train/loop";
import { paneLabel, type StagePane } from "../layout/stagePane";
import { SplitIcon } from "./toolIcons";

export function TransportBar({
  loop,
  loopError,
  baseBpm,
  freeBpm,
  rate,
  hasAudio,
  metronome,
  guide,
  showSplit,
  pane,
  onLoop,
  onTempo,
  onMetronome,
  onGuide,
  onPane,
}: {
  loop: LoopMarks;
  loopError: string;
  baseBpm: number;
  freeBpm: number;
  rate: number;
  hasAudio: boolean;
  metronome: boolean;
  guide: boolean;
  showSplit: boolean;
  pane: StagePane;
  onLoop: (marks: LoopMarks, error: string) => void;
  onTempo: (bpm: number, rate: number) => void;
  onMetronome: (on: boolean) => void;
  onGuide: (on: boolean) => void;
  onPane: () => void;
}) {
  const felt = feltBpm(baseBpm, rate, hasAudio, freeBpm);
  const bounds = tempoBounds(hasAudio ? baseBpm : freeBpm, hasAudio);
  return (
    <div className="transport" role="group" aria-label="Andamento">
      <button
        type="button"
        className={`choice${loop.enabled ? " is-on" : ""}`}
        aria-pressed={loop.enabled}
        onClick={() => {
          const result = toggleLoop(loop);
          onLoop(result.marks, result.error ?? "");
        }}
      >
        Loop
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
      <button type="button" className={`choice${metronome ? " is-on" : ""}`} aria-pressed={metronome} onClick={() => onMetronome(!metronome)}>
        Metrônomo
      </button>
      <button type="button" className={`choice${guide ? " is-on" : ""}`} aria-pressed={guide} onClick={() => onGuide(!guide)}>
        Ouvir guia
      </button>
      {showSplit ? (
        <button type="button" className="round-btn" aria-label={paneLabel(pane)} title={paneLabel(pane)} onClick={onPane}>
          <SplitIcon />
        </button>
      ) : null}
      {loopError ? <span className="transport-error">{loopError}</span> : null}
    </div>
  );
}
