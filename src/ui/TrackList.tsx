import { useState } from "react";
import {
  allMidiDrumsMuted,
  effectiveDrumGroupGain,
  type DynamicMixPanelState,
  type MidiDrumGroup,
  type MidiDrumGroupId,
  type MidiDrumMixState,
} from "../audio/midiMix";
import type { MixRow } from "../audio/mixRows";
import { isAudible, type TrackMix } from "../audio/trackMix";
import { DEFAULT_COLORS, type PieceColors } from "../pieces/colors";
import { separateButtonLabel, type CheckpointSummary } from "../separate/checkpoint";
import { BandInstrumentIcon, type IconTheme } from "./BandInstrumentIcons";
import { DrumPieceIcon } from "./DrumPieceIcon";
import { MidiIcon, SoundIcon } from "./toolIcons";
import { iconForMixRow } from "./trackIcon";
import { HeadphonesIcon, SpeakerOffIcon } from "./transportIcons";

export type TrackListProps = {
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
};

export function TrackList({
  dynamicMix,
  mix,
  volumes,
  midiDrumMix,
  masterVolume,
  masterMuted = false,
  onMasterVolume,
  onToggleMasterMute,
  onResetVolumes,
  pieceColors = DEFAULT_COLORS,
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
}: TrackListProps) {
  const [drumsExpanded, setDrumsExpanded] = useState(false);

  const renderStandardRow = (row: MixRow, allowSolo: boolean) => {
    const solo = allowSolo && mix.solo === row.id;
    const muted = Boolean(mix.muted[row.id]);
    const quiet = allowSolo ? !isAudible(mix, row.id) : muted;
    const rawVol = volumes[row.id] ?? (row.id === "drums" && row.kind === "audio" ? 0.7 : 1);
    const pct = Math.round((muted ? 0 : rawVol) * 100);

    return (
      <li
        key={row.id}
        className={`track-row${solo ? " is-solo" : ""}${quiet ? " is-quiet" : ""}`}
        data-track={row.id}
        data-track-kind={row.kind}
      >
        <div className="track-row-top">
          <span className="track-mark" aria-hidden="true">
            <BandInstrumentIcon instrument={iconForMixRow(row)} theme={iconTheme} size={26} />
          </span>
          <span className="track-name">{row.label}</span>
          {allowSolo ? (
            <button
              type="button"
              className={`track-solo${solo ? " is-on" : ""}`}
              aria-label={`Solo ${row.label}`}
              aria-pressed={solo}
              title={`Solo ${row.label}`}
              onClick={() => onSolo(row.id)}
            >
              <HeadphonesIcon size={20} />
            </button>
          ) : null}
          <button
            type="button"
            className={`track-mute${muted ? " is-on" : ""}`}
            aria-label={muted ? `Ativar ${row.label}` : `Silenciar ${row.label}`}
            aria-pressed={muted}
            title={muted ? `Ativar ${row.label}` : `Silenciar ${row.label}`}
            onClick={() => onMute(row.id)}
          >
            <SpeakerOffIcon size={20} />
          </button>
        </div>
        <div className="track-vol-row">
          <input
            type="range"
            className="track-vol-slider"
            min={0}
            max={100}
            step={1}
            value={pct}
            aria-label={`Volume de ${row.label}`}
            onChange={(event) => onVolume(row.id, Number(event.target.value) / 100)}
          />
          <span className="track-vol-pct" aria-hidden="true">
            {pct}%
          </span>
        </div>
      </li>
    );
  };

  const renderDrumGroupRow = (group: MidiDrumGroup, nested: boolean) => {
    const effective = effectiveDrumGroupGain(midiDrumMix, group.id);
    const muted = midiDrumMix.masterMuted || midiDrumMix.muted[group.id] || effective <= 1e-4;
    const rawVol = midiDrumMix.volumes[group.id] ?? 1;
    const pct = Math.round((muted ? 0 : rawVol) * 100);
    const color = pieceColors[group.iconPiece] ?? DEFAULT_COLORS[group.iconPiece];

    return (
      <li
        key={group.trackId}
        className={`track-row${nested ? " is-subtrack" : ""}${muted ? " is-quiet" : ""}`}
        data-track={group.trackId}
        data-drum-group={group.id}
        data-track-kind="midi-drum"
      >
        <div className="track-row-top">
          <span className="track-mark" aria-hidden="true">
            <DrumPieceIcon piece={group.iconPiece} color={color} size={24} decorative />
          </span>
          <span className="track-name">{group.label}</span>
          <button
            type="button"
            className={`track-mute${muted ? " is-on" : ""}`}
            aria-label={muted ? `Ativar ${group.label}` : `Silenciar ${group.label}`}
            aria-pressed={muted}
            title={muted ? `Ativar ${group.label}` : `Silenciar ${group.label}`}
            onClick={() => onToggleMidiDrumGroup(group.id)}
          >
            <SpeakerOffIcon size={20} />
          </button>
        </div>
        <div className="track-vol-row">
          <input
            type="range"
            className="track-vol-slider"
            min={0}
            max={100}
            step={1}
            value={pct}
            aria-label={`Volume de ${group.label}`}
            onChange={(event) => onMidiDrumGroupVolume(group.id, Number(event.target.value) / 100)}
          />
          <span className="track-vol-pct" aria-hidden="true">
            {pct}%
          </span>
        </div>
      </li>
    );
  };

  const { view } = dynamicMix;
  const masterPct = Math.round((masterMuted ? 0 : (masterVolume ?? 0.85)) * 100);

  return (
    <div className="track-list" data-screen="tracks" data-mix-mode={view.kind}>
      {onMasterVolume ? (
        <div className={`master-vol-card${masterMuted ? " is-muted" : ""}`} data-master-volume="1">
          <div className="master-vol-head">
            <span className="master-vol-title">
              <SoundIcon />
              <span>Volume Mestre</span>
            </span>
            <button
              type="button"
              className={`track-mute master-mute-btn${masterMuted ? " is-on" : ""}`}
              aria-label={masterMuted ? "Desmutar Volume Mestre" : "Silenciar Volume Mestre"}
              aria-pressed={masterMuted}
              title={masterMuted ? "Ativar som mestre" : "Silenciar tudo (Mute mestre)"}
              onClick={onToggleMasterMute}
            >
              <SpeakerOffIcon size={20} />
            </button>
          </div>
          <div className="track-vol-row">
            <input
              type="range"
              className="track-vol-slider"
              min={0}
              max={100}
              step={1}
              value={masterPct}
              aria-label="Volume Mestre"
              onChange={(event) => onMasterVolume(Number(event.target.value) / 100)}
            />
            <span className="track-vol-pct" aria-hidden="true">
              {masterMuted ? "Mudo" : `${masterPct}%`}
            </span>
          </div>
        </div>
      ) : null}
      <div className="mix-source-switch" role="group" aria-label="Modo de reprodução">
        <button
          type="button"
          className={`mix-source-btn${dynamicMix.activeSource === "audio" ? " is-active" : ""}`}
          data-source-btn="audio"
          aria-pressed={dynamicMix.activeSource === "audio"}
          disabled={dynamicMix.audioDisabled}
          title={dynamicMix.audioDisabled ? dynamicMix.audioDisabledTitle : "Tocar com áudio da música"}
          aria-label={
            dynamicMix.audioDisabled ? `Áudio — ${dynamicMix.audioDisabledTitle}` : "Áudio"
          }
          onClick={() => onSourceChange("audio")}
        >
          <SoundIcon />
          <span>Áudio</span>
        </button>
        <button
          type="button"
          className={`mix-source-btn${dynamicMix.activeSource === "midi" ? " is-active" : ""}`}
          data-source-btn="midi"
          aria-pressed={dynamicMix.activeSource === "midi"}
          title="Tocar em Modo MIDI com trilhas separadas"
          aria-label="Tocar em MIDI"
          onClick={() => onSourceChange("midi")}
        >
          <MidiIcon />
          <span>Tocar em MIDI</span>
        </button>
      </div>

      {view.kind === "audio-single" ? (
        <>
          <ul>{renderStandardRow(view.songRow, false)}</ul>
          <div className="mix-separate-box">
            {separating ? (
              <>
                <button
                  type="button"
                  className="mix-separate-btn"
                  data-action="separate-stems"
                  disabled
                >
                  Separando trilhas…
                </button>
                {progress ? (
                  <p className="track-note" role="status">
                    {progress}
                  </p>
                ) : null}
                {onCancelSeparate ? (
                  <button
                    type="button"
                    className="mix-cancel-btn"
                    onClick={onCancelSeparate}
                  >
                    Cancelar separação
                  </button>
                ) : null}
              </>
            ) : view.showSeparateButton && onSeparate ? (
              <button
                type="button"
                className="mix-separate-btn"
                data-action="separate-stems"
                onClick={onSeparate}
              >
                {separateButtonLabel(false, resumeCheckpoint)}
              </button>
            ) : blocked ? (
              <p className="track-note" role="status">
                {blocked}
              </p>
            ) : null}
          </div>
        </>
      ) : null}

      {view.kind === "audio-separated" ? (
        <ul>{view.rows.map((row) => renderStandardRow(row, true))}</ul>
      ) : null}

      {view.kind === "midi" ? (
        <>
          {separating && progress ? (
            <p className="track-note is-bg-sep" role="status">
              {progress}
            </p>
          ) : null}
          {view.collapseDrumsIntoGroup ? (
            <ul>
              {view.drumGroups.length > 0 ? (
                <li
                  className={`track-row is-drum-parent${allMidiDrumsMuted(midiDrumMix, view.drumGroups) ? " is-quiet" : ""}`}
                  data-track="drums"
                  data-track-kind="midi-drum-group"
                >
                  <div className="track-row-top">
                    <span className="track-mark" aria-hidden="true">
                      <BandInstrumentIcon instrument="drums" theme={iconTheme} size={26} />
                    </span>
                    <span className="track-name">Bateria</span>
                    <button
                      type="button"
                      className={`track-chip${allMidiDrumsMuted(midiDrumMix, view.drumGroups) ? " is-on" : ""}`}
                      data-action="toggle-all-drums"
                      aria-pressed={allMidiDrumsMuted(midiDrumMix, view.drumGroups)}
                      title={
                        allMidiDrumsMuted(midiDrumMix, view.drumGroups)
                          ? "Ativar bateria MIDI"
                          : "Desativar toda a bateria MIDI"
                      }
                      onClick={onToggleAllMidiDrums}
                    >
                      {allMidiDrumsMuted(midiDrumMix, view.drumGroups) ? "Com bateria" : "Sem bateria"}
                    </button>
                    <button
                      type="button"
                      className="track-expand"
                      aria-expanded={drumsExpanded}
                      aria-label={drumsExpanded ? "Recolher peças da bateria" : "Expandir peças da bateria"}
                      title={drumsExpanded ? "Recolher peças" : "Expandir peças da bateria"}
                      onClick={() => setDrumsExpanded((prev) => !prev)}
                    >
                      {drumsExpanded ? "▾" : "▸"}
                    </button>
                    <button
                      type="button"
                      className={`track-mute${allMidiDrumsMuted(midiDrumMix, view.drumGroups) ? " is-on" : ""}`}
                      aria-label={
                        allMidiDrumsMuted(midiDrumMix, view.drumGroups)
                          ? "Ativar Bateria"
                          : "Silenciar Bateria"
                      }
                      aria-pressed={allMidiDrumsMuted(midiDrumMix, view.drumGroups)}
                      title={
                        allMidiDrumsMuted(midiDrumMix, view.drumGroups)
                          ? "Ativar Bateria"
                          : "Silenciar Bateria"
                      }
                      onClick={onToggleAllMidiDrums}
                    >
                      <SpeakerOffIcon size={20} />
                    </button>
                  </div>
                  <div className="track-vol-row">
                    <input
                      type="range"
                      className="track-vol-slider"
                      min={0}
                      max={100}
                      step={1}
                      value={
                        allMidiDrumsMuted(midiDrumMix, view.drumGroups)
                          ? 0
                          : Math.round(midiDrumMix.masterVolume * 100)
                      }
                      aria-label="Volume de Bateria"
                      onChange={(event) => onMidiDrumMasterVolume(Number(event.target.value) / 100)}
                    />
                    <span className="track-vol-pct" aria-hidden="true">
                      {allMidiDrumsMuted(midiDrumMix, view.drumGroups)
                        ? 0
                        : Math.round(midiDrumMix.masterVolume * 100)}
                      %
                    </span>
                  </div>
                  {drumsExpanded ? (
                    <ul className="track-sublist" aria-label="Peças da bateria MIDI">
                      {view.drumGroups.map((group) => renderDrumGroupRow(group, true))}
                    </ul>
                  ) : null}
                </li>
              ) : null}
              {view.melodicTracks.map((row) => renderStandardRow(row, true))}
            </ul>
          ) : (
            <>
              {view.drumGroups.length > 0 ? (
                <div className="midi-drums-head">
                  <span className="midi-drums-title">Bateria MIDI</span>
                  <button
                    type="button"
                    className={`track-chip${allMidiDrumsMuted(midiDrumMix, view.drumGroups) ? " is-on" : ""}`}
                    data-action="toggle-all-drums"
                    aria-pressed={allMidiDrumsMuted(midiDrumMix, view.drumGroups)}
                    onClick={onToggleAllMidiDrums}
                  >
                    {allMidiDrumsMuted(midiDrumMix, view.drumGroups) ? "Ativar bateria" : "Sem bateria"}
                  </button>
                </div>
              ) : null}
              <ul>{view.drumGroups.map((group) => renderDrumGroupRow(group, false))}</ul>
            </>
          )}
        </>
      ) : null}
      {onResetVolumes ? (
        <div className="track-reset-row">
          <button type="button" className="track-reset-btn" onClick={onResetVolumes}>
            Restaurar volumes
          </button>
        </div>
      ) : null}
    </div>
  );
}
