import { useState } from "react";
import {
  TEMPO_PERCENTS,
  feltBpm,
  percentOfSong,
  stepFelt,
  tempoBounds,
  tempoFromFelt,
  type TempoPercent,
} from "../train/tempoControl";

export function BpmStepper({
  songBpm,
  rate,
  freeBpm,
  hasAudio,
  onTempo,
}: {
  songBpm: number;
  rate: number;
  freeBpm: number;
  hasAudio: boolean;
  onTempo: (bpm: number, rate: number) => void;
}) {
  const felt = feltBpm(songBpm, rate, hasAudio, freeBpm);
  const bounds = tempoBounds(hasAudio ? songBpm : freeBpm, hasAudio);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? String(felt);

  function applyFelt(nextFelt: number) {
    const clamped = Math.min(bounds.max, Math.max(bounds.min, Math.round(nextFelt)));
    const next = tempoFromFelt(songBpm, clamped, hasAudio);
    onTempo(next.bpm, next.rate);
    setDraft(null);
  }

  function applyPercent(percent: TempoPercent) {
    const next = percentOfSong(songBpm, percent, hasAudio);
    onTempo(next.bpm, next.rate);
    setDraft(null);
    setOpen(false);
  }

  function typedOrFelt(): number {
    if (draft == null || draft === "") return felt;
    const typed = Number(draft);
    return Number.isFinite(typed) ? typed : felt;
  }

  return (
    <div
      className={`bpm-step candy-pill-white${open ? " is-open" : ""}`}
      data-screen="bpm"
      onBlur={(event) => {
        if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
        if (draft != null && draft !== "") applyFelt(Number(draft));
        setOpen(false);
      }}
    >
      <button type="button" className="bpm-minus" aria-label="Diminuir 5 BPM" onClick={() => applyFelt(stepFelt(typedOrFelt(), -1, bounds))}>
        −
      </button>
      <input
        aria-label="BPM"
        inputMode="numeric"
        value={shown}
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          setOpen(true);
          setDraft(event.target.value.replace(/[^\d]/g, "").slice(0, 3));
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            applyFelt(Number(shown));
            setOpen(false);
          }
          if (event.key === "Escape") setOpen(false);
        }}
      />
      <button type="button" className="bpm-plus" aria-label="Aumentar 5 BPM" onClick={() => applyFelt(stepFelt(typedOrFelt(), 1, bounds))}>
        +
      </button>
      {open ? (
        <div className="bpm-presets" role="group" aria-label="Atalhos de andamento">
          {TEMPO_PERCENTS.map((percent) => (
            <button key={percent} type="button" onPointerDown={(event) => event.preventDefault()} onClick={() => applyPercent(percent)}>
              {percent}%
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
