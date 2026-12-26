import { useEffect, useState } from "react";
import { formatBuildStamp } from "../../buildInfo";
import type { MidiDevice, MidiMonitorEvent } from "../../input/InputHub";
import type { MidiStatus } from "../../input/midiMap";
import type {
  GlobalAudioSettings,
  GlobalMidiSettings,
  GlobalSettings,
  GlobalSystemSettings,
} from "../../prefs/globalSettings";
import { GlobalAudioTab } from "./GlobalAudioTab";
import { GlobalMidiTab } from "./GlobalMidiTab";
import { GlobalSystemTab } from "./GlobalSystemTab";
import type { CalibrationHost } from "./LatencyCalibrator";
import "./settingsModal.css";

export type GlobalSettingsTabId = "midi" | "audio" | "system";

export function GlobalSettingsModal({
  initialTab = "midi",
  settings,
  devices,
  selectedDeviceId,
  midiStatus,
  midiError = null,
  midiMonitor,
  lastMidiEvent,
  profileCount,
  onSelectDevice,
  onRefreshDevices,
  onReconnectMidi,
  onOpenPadMapping,
  onPatchMidi,
  onPatchAudio,
  onPatchSystem,
  onTestMetronome,
  onTestSound,
  calibrationHost,
  onExportBackup,
  onImportBackup,
  onClearCache,
  onClose,
}: {
  initialTab?: GlobalSettingsTabId;
  settings: GlobalSettings;
  devices: readonly MidiDevice[];
  selectedDeviceId: string;
  midiStatus: MidiStatus;
  midiError?: string | null;
  midiMonitor: string;
  lastMidiEvent: MidiMonitorEvent | null;
  profileCount: number;
  onSelectDevice: (id: string) => void;
  onRefreshDevices: () => void;
  onReconnectMidi?: () => void;
  onOpenPadMapping: () => void;
  onPatchMidi: (patch: Partial<GlobalMidiSettings>) => void;
  onPatchAudio: (patch: Partial<GlobalAudioSettings>) => void;
  onPatchSystem: (patch: Partial<GlobalSystemSettings>) => void;
  onTestMetronome: () => void;
  onTestSound: () => void;
  calibrationHost?: CalibrationHost;
  onExportBackup: () => void;
  onImportBackup: (rawJson: string) => { ok: boolean; message: string };
  onClearCache: () => Promise<{ clearedStems: boolean; clearedModel: boolean }>;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<GlobalSettingsTabId>(initialTab);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="gset-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="global-settings-title"
      data-screen="global-settings"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="gset-dialog">
        <header className="gset-header">
          <div>
            <h2 id="global-settings-title" className="gset-title">
              Configurações Globais
            </h2>
            <p className="gset-subtitle">Hardware, áudio e sistema compartilhados por todos os perfis</p>
          </div>
          <button type="button" className="gset-close" aria-label="Fechar configurações globais" onClick={onClose}>
            ✕
          </button>
        </header>

        <div className="gset-tabs" role="tablist" aria-label="Abas de configurações globais">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "midi"}
            className={`gset-tab${tab === "midi" ? " is-active" : ""}`}
            onClick={() => setTab("midi")}
          >
            MIDI
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "audio"}
            className={`gset-tab${tab === "audio" ? " is-active" : ""}`}
            onClick={() => setTab("audio")}
          >
            Áudio
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "system"}
            className={`gset-tab${tab === "system" ? " is-active" : ""}`}
            onClick={() => setTab("system")}
          >
            Sistema
          </button>
        </div>

        <div className="gset-body">
          {tab === "midi" ? (
            <GlobalMidiTab
              settings={settings.midi}
              devices={devices}
              selectedDeviceId={selectedDeviceId}
              midiStatus={midiStatus}
              midiError={midiError}
              midiMonitor={midiMonitor}
              lastMidiEvent={lastMidiEvent}
              showPadMappingAction
              onSelectDevice={onSelectDevice}
              onRefreshDevices={onRefreshDevices}
              onReconnectMidi={onReconnectMidi}
              onOpenPadMapping={onOpenPadMapping}
              onChange={onPatchMidi}
            />
          ) : tab === "audio" ? (
            <GlobalAudioTab
              settings={settings.audio}
              onChange={onPatchAudio}
              onTestMetronome={onTestMetronome}
              onTestSound={onTestSound}
              calibrationHost={calibrationHost}
            />
          ) : (
            <GlobalSystemTab
              settings={settings.system}
              profileCount={profileCount}
              onChange={onPatchSystem}
              onExportBackup={onExportBackup}
              onImportBackup={onImportBackup}
              onClearCache={onClearCache}
            />
          )}
        </div>

        <footer className="gset-footer">
          <span className="gset-build-stamp" data-build-stamp title="Versão e commit em execução neste aparelho">
            {formatBuildStamp()}
          </span>
          <button type="button" className="gset-btn is-accent" onClick={onClose}>
            Concluir
          </button>
        </footer>
      </div>
    </div>
  );
}
