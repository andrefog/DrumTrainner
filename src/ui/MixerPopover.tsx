import { useEffect, useRef, useState, type ReactNode } from "react";
import type {
  DynamicMixPanelState,
  MidiDrumGroupId,
  MidiDrumMixState,
} from "../audio/midiMix";
import type { TrackMix } from "../audio/trackMix";
import type { PieceColors } from "../pieces/colors";
import type { CheckpointSummary } from "../separate/checkpoint";
import type { IconTheme } from "./BandInstrumentIcons";
import { MixIcon } from "./toolIcons";
import { TrackList } from "./TrackList";

export function MixerPopover({
  dynamicMix,
  mix,
  volumes,
  midiDrumMix,
  masterVolume,
  masterMuted = false,
  onMasterVolume,
  onToggleMasterMute,
  onResetVolumes,
  pieceColors,
  separating,
  progress,
  blocked,
  resumeCheckpoint,
  iconTheme,
  onSourceChange,
  onMute,
  onSolo,
  onVolume,
  onToggleMidiDrumGroup,
  onMidiDrumGroupVolume,
  onToggleAllMidiDrums,
  onMidiDrumMasterVolume,
  onSeparate,
  onCancelSeparate,
  children,
}: {
  dynamicMix: DynamicMixPanelState;
  mix: TrackMix;
  volumes: Readonly<Record<string, number>>;
  midiDrumMix: MidiDrumMixState;
  masterVolume?: number;
  masterMuted?: boolean;
  onMasterVolume?: (volume: number) => void;
  onToggleMasterMute?: () => void;
  onResetVolumes?: () => void;
  pieceColors?: PieceColors;
  separating: boolean;
  progress: string;
  blocked: string;
  resumeCheckpoint?: Pick<CheckpointSummary, "completedSegments" | "totalSegments"> | null;
  iconTheme: IconTheme;
  onSourceChange: (source: "audio" | "midi") => void;
  onMute: (id: string) => void;
  onSolo: (id: string) => void;
  onVolume: (id: string, volume: number) => void;
  onToggleMidiDrumGroup: (groupId: MidiDrumGroupId) => void;
  onMidiDrumGroupVolume: (groupId: MidiDrumGroupId, volume: number) => void;
  onToggleAllMidiDrums: () => void;
  onMidiDrumMasterVolume: (volume: number) => void;
  onSeparate?: () => void;
  onCancelSeparate?: () => void;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"mix" | "settings">("mix");
  const anchor = useRef<HTMLDivElement>(null);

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

  return (
    <div className="mixer-anchor" ref={anchor}>
      <button
        type="button"
        className={`round-btn${open ? " is-on" : ""}${masterMuted ? " is-master-muted" : ""}`}
        aria-label={masterMuted ? "Mix (Volume Mestre silenciado)" : "Mix"}
        title={masterMuted ? "Mix (Volume Mestre silenciado)" : "Mix"}
        aria-pressed={open}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => {
          setTab("mix");
          setOpen((value) => !value);
        }}
      >
        <MixIcon />
      </button>
      {open ? (
        <div className="mixer-pop" role="dialog" aria-label="Mix" data-screen="mixer-pop">
          <div className="mixer-head">
            <div className="mixer-tabs" role="tablist" aria-label="Mix">
              <button
                type="button"
                role="tab"
                aria-selected={tab === "mix"}
                onClick={() => setTab("mix")}
              >
                Mix
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "settings"}
                onClick={() => setTab("settings")}
              >
                Áudio / Sync
              </button>
            </div>
            <button
              type="button"
              className="mixer-close"
              aria-label="Fechar"
              title="Fechar"
              onClick={() => setOpen(false)}
            >
              ×
            </button>
          </div>
          {tab === "mix" ? (
            <div role="tabpanel">
              <TrackList
                dynamicMix={dynamicMix}
                mix={mix}
                volumes={volumes}
                midiDrumMix={midiDrumMix}
                masterVolume={masterVolume}
                masterMuted={masterMuted}
                onMasterVolume={onMasterVolume}
                onToggleMasterMute={onToggleMasterMute}
                onResetVolumes={onResetVolumes}
                pieceColors={pieceColors}
                separating={separating}
                progress={progress}
                blocked={blocked}
                resumeCheckpoint={resumeCheckpoint}
                iconTheme={iconTheme}
                onSourceChange={onSourceChange}
                onMute={onMute}
                onSolo={onSolo}
                onVolume={onVolume}
                onToggleMidiDrumGroup={onToggleMidiDrumGroup}
                onMidiDrumGroupVolume={onMidiDrumGroupVolume}
                onToggleAllMidiDrums={onToggleAllMidiDrums}
                onMidiDrumMasterVolume={onMidiDrumMasterVolume}
                onSeparate={onSeparate}
                onCancelSeparate={onCancelSeparate}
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
