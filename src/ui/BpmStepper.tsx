import { useRef, useState } from "react";
import {
  bpmPresets,
  feltBpm,
  originalTempo,
  sanitizeBpm,
  stepFelt,
  tempoFromFelt,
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
  const originalBpm = sanitizeBpm(songBpm, 120);
  const felt = feltBpm(songBpm, rate, hasAudio, freeBpm);
  const presets = bpmPresets(originalBpm);
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? String(felt);
  const isOriginal = felt === originalBpm;

  function applyFelt(nextFelt: number) {
    if (!Number.isFinite(nextFelt) || nextFelt < 1) {
      setDraft(null);
      return;
    }
    const next = tempoFromFelt(songBpm, nextFelt, hasAudio);
    onTempo(next.bpm, next.rate);
    setDraft(null);
  }

  function applyOriginal() {
    const next = originalTempo(songBpm, hasAudio);
    onTempo(next.bpm, next.rate);
    setDraft(null);
    setOpen(false);
  }

  function typedOrFelt(): number {
    if (draft == null || draft === "") return felt;
    const typed = Number(draft);
    return Number.isFinite(typed) && typed >= 1 ? typed : felt;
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
      <button
        type="button"
        className="bpm-minus"
        aria-label="Diminuir 5 BPM"
        onClick={() => applyFelt(stepFelt(typedOrFelt(), -1))}
      >
        −
      </button>
      <div
        className="bpm-readout"
        onClick={() => {
          setOpen(true);
          inputRef.current?.focus();
        }}
      >
        <input
          ref={inputRef}
          aria-label="BPM"
          inputMode="numeric"
          value={shown}
          size={Math.max(3, shown.length)}
          onFocus={(event) => {
            setOpen(true);
            event.currentTarget.select();
          }}
          onChange={(event) => {
            setOpen(true);
            setDraft(event.target.value.replace(/[^\d]/g, ""));
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              applyFelt(Number(shown));
              setOpen(false);
              event.currentTarget.blur();
            }
            if (event.key === "Escape") {
              setDraft(null);
              setOpen(false);
              event.currentTarget.blur();
            }
          }}
        />
        <span className="bpm-unit" aria-hidden="true">BPM</span>
      </div>
      <button
        type="button"
        className="bpm-plus"
        aria-label="Aumentar 5 BPM"
        onClick={() => applyFelt(stepFelt(typedOrFelt(), 1))}
      >
        +
      </button>
      {open ? (
        <div className="bpm-presets" role="group" aria-label="Atalhos de BPM">
          <button
            type="button"
            className={`bpm-preset-original${isOriginal ? " is-on" : ""}`}
            onPointerDown={(event) => event.preventDefault()}
            onClick={applyOriginal}
          >
            ↺ Original ({originalBpm} BPM)
          </button>
          <div className="bpm-preset-row">
            {presets.map((bpm) => (
              <button
                key={bpm}
                type="button"
                className={felt === bpm ? "is-on" : undefined}
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => {
                  applyFelt(bpm);
                  setOpen(false);
                }}
              >
                {bpm} BPM
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
