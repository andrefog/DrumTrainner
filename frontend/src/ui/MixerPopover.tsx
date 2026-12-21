import { useEffect, useRef, useState, type ReactNode } from "react";
import type { MixRow } from "../audio/mixRows";
import type { TrackMix } from "../audio/trackMix";
import type { IconTheme } from "./BandInstrumentIcons";
import { MixIcon } from "./toolIcons";
import { TrackList } from "./TrackList";

export function MixerPopover({
  rows,
  mix,
  guide,
  notice,
  progress,
  blocked,
  iconTheme,
  onMute,
  onSolo,
  onGuide,
  onSeparate,
  children,
}: {
  rows: MixRow[];
  mix: TrackMix;
  guide: boolean;
  notice: boolean;
  progress: string;
  blocked: string;
  iconTheme: IconTheme;
  onMute: (id: string) => void;
  onSolo: (id: string) => void;
  onGuide: (on: boolean) => void;
  onSeparate?: () => void;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"guides" | "mix">("guides");
  const anchor = useRef<HTMLDivElement>(null);
  const shown = guideRows(rows, mix, guide);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (!anchor.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function mute(id: string) {
    if (shown.synthetic && id === "drums") {
      onGuide(!guide);
      return;
    }
    onMute(id);
  }

  function solo(id: string) {
    if (shown.synthetic && id === "drums") {
      onGuide(!guide);
      return;
    }
    onSolo(id);
  }

  return (
    <div className="mixer-anchor" ref={anchor}>
      <button
        type="button"
        className={`round-btn${open ? " is-on" : ""}`}
        aria-label="Mixer"
        title="Mixer"
        aria-pressed={open}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => {
          setTab("guides");
          setOpen((value) => !value);
        }}
      >
        <MixIcon />
      </button>
      {open ? (
        <div className="mixer-pop" role="dialog" aria-label="Mixer" data-screen="mixer-pop">
          <div className="mixer-head">
            <div className="mixer-tabs" role="tablist" aria-label="Mixer">
              <button type="button" role="tab" aria-selected={tab === "guides"} onClick={() => setTab("guides")}>
                Guias
              </button>
              <button type="button" role="tab" aria-selected={tab === "mix"} onClick={() => setTab("mix")}>
                Mix / Demucs
              </button>
            </div>
            <button type="button" className="mixer-close" aria-label="Fechar" title="Fechar" onClick={() => setOpen(false)}>
              ×
            </button>
          </div>
          {tab === "guides" ? (
            <div role="tabpanel">
              <TrackList
                rows={shown.rows}
                mix={shown.mix}
                notice={notice}
                progress={progress}
                  blocked={blocked}
                  iconTheme={iconTheme}
                  onMute={mute}
                onSolo={solo}
                onSeparate={onSeparate}
              />
            </div>
          ) : (
            <div role="tabpanel">{children}</div>
          )}
        </div>
      ) : null}
    </div>
  );
}

/** Presets have no mix rows. The guide still needs the Bateria row the chart uses. */
function guideRows(rows: MixRow[], mix: TrackMix, guide: boolean): { rows: MixRow[]; mix: TrackMix; synthetic: boolean } {
  if (rows.some((row) => row.id === "drums")) return { rows, mix, synthetic: false };
  return {
    synthetic: true,
    rows: [{ id: "drums", label: "Bateria", stem: null, kind: "guide" }, ...rows],
    mix: { ...mix, muted: { ...mix.muted, drums: !guide } },
  };
}
