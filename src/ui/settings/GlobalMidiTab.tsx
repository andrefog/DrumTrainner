import type { MidiDevice, MidiMonitorEvent } from "../../input/InputHub";
import type { MidiStatus } from "../../input/midiMap";
import type { GlobalMidiSettings } from "../../prefs/globalSettings";
import { HitTraceMidiSection } from "../HitTraceControls";
import { midiStatusSummary } from "./midiStatus";

export function GlobalMidiTab({
  settings,
  devices,
  selectedDeviceId,
  midiStatus,
  midiError = null,
  midiMonitor,
  lastMidiEvent,
  showPadMappingAction = true,
  onSelectDevice,
  onRefreshDevices,
  onReconnectMidi,
  onOpenPadMapping,
  onChange,
}: {
  settings: GlobalMidiSettings;
  devices: readonly MidiDevice[];
  selectedDeviceId: string;
  midiStatus: MidiStatus;
  midiError?: string | null;
  midiMonitor: string;
  lastMidiEvent: MidiMonitorEvent | null;
  showPadMappingAction?: boolean;
  onSelectDevice: (id: string) => void;
  onRefreshDevices: () => void;
  onReconnectMidi?: () => void;
  onOpenPadMapping?: () => void;
  onChange: (patch: Partial<GlobalMidiSettings>) => void;
}) {
  const summary = midiStatusSummary(midiStatus, devices, selectedDeviceId);
  const velPct = lastMidiEvent ? Math.round((lastMidiEvent.velocity / 127) * 100) : 0;
  const handleReconnect = onReconnectMidi ?? onRefreshDevices;

  return (
    <div className="gset-panel" data-tab="midi">
      <section className="gset-card">
        <div className="gset-card-head">
          <div>
            <h3 className="gset-card-title">Dispositivo de entrada Web MIDI</h3>
            <p className="gset-card-sub">
              Status atual: <strong className={summary.connected ? "is-ok" : "is-warn"}>{summary.label}</strong>
            </p>
          </div>
          <div className="gset-card-actions" style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button
              type="button"
              className={`gset-btn${midiStatus === "denied" || midiStatus === "error" ? " is-accent" : ""}`}
              onClick={handleReconnect}
              aria-label="Tentar conectar MIDI novamente"
            >
              Tentar conectar MIDI novamente
            </button>
            <button
              type="button"
              className="gset-btn"
              onClick={onRefreshDevices}
              aria-label="Atualizar lista de dispositivos MIDI"
            >
              Atualizar
            </button>
          </div>
        </div>

        {midiStatus === "error" && midiError ? (
          <p className="gset-midi-note is-ignored" role="alert" data-midi-error="1">
            Erro reportado pelo navegador: <code>{midiError}</code>
          </p>
        ) : midiStatus === "denied" ? (
          <p className="gset-midi-note is-ignored" role="status">
            O navegador recusou o acesso MIDI. Verifique se MIDI está permitido nas configurações do site e toque em{" "}
            <strong>Tentar conectar MIDI novamente</strong>.
          </p>
        ) : null}

        <label className="gset-field">
          <span className="gset-field-label">Bateria / Módulo conectado</span>
          <select
            className="gset-select"
            aria-label="Dispositivo de entrada Web MIDI"
            value={selectedDeviceId}
            onChange={(event) => onSelectDevice(event.target.value)}
          >
            <option value="">— Modo teclado / sem dispositivo —</option>
            {devices.map((device) => (
              <option key={device.id} value={device.id}>
                {device.name}
              </option>
            ))}
          </select>
        </label>
      </section>

      <section className="gset-card">
        <h3 className="gset-card-title">Monitor MIDI ao vivo</h3>
        <p className="gset-card-sub">Bata em qualquer pad para verificar nota bruta, peça mapeada e intensidade.</p>
        <div className="gset-midi-monitor" role="status" aria-live="polite">
          {lastMidiEvent ? (
            <>
              <div className="gset-midi-metrics">
                <div className="gset-midi-pill">
                  <span>Nota MIDI</span>
                  <strong>{lastMidiEvent.rawNote}</strong>
                </div>
                <div className="gset-midi-pill">
                  <span>Voz mapeada</span>
                  <strong>{lastMidiEvent.pieceLabel}</strong>
                </div>
                <div className="gset-midi-pill">
                  <span>Velocity</span>
                  <strong>{lastMidiEvent.velocity}</strong>
                </div>
              </div>
              <div className="gset-vel-bar" aria-hidden="true">
                <span style={{ width: `${velPct}%` }} />
              </div>
              {lastMidiEvent.ignoredReason ? (
                <p className="gset-midi-note is-ignored">Ignorado: {lastMidiEvent.ignoredReason}</p>
              ) : null}
            </>
          ) : (
            <p className="gset-midi-empty">{midiMonitor || "Aguardando batida MIDI…"}</p>
          )}
        </div>
      </section>

      {showPadMappingAction && onOpenPadMapping ? (
        <section className="gset-card gset-card-row">
          <div>
            <h3 className="gset-card-title">Mapeamento de pads e cores</h3>
            <p className="gset-card-sub">Personalize notas MIDI de cada peça e atalhos de teclado/joystick.</p>
          </div>
          <button type="button" className="gset-btn is-accent" onClick={onOpenPadMapping}>
            Mapear pads →
          </button>
        </section>
      ) : (
        <p className="gset-inline-note">
          O mapeamento de pads e cores fica no atalho dedicado <strong>Dispositivo</strong> do menu principal.
        </p>
      )}

      <section className="gset-card">
        <h3 className="gset-card-title">Filtros anti-rebote e crosstalk</h3>

        <label className="gset-slider-block">
          <div className="gset-slider-top">
            <span>Anti-rebote (Debounce)</span>
            <strong>{settings.debounceMs} ms</strong>
          </div>
          <input
            type="range"
            min={0}
            max={120}
            step={1}
            aria-label="Anti-rebote (Debounce em ms)"
            value={settings.debounceMs}
            onChange={(event) => onChange({ debounceMs: Number(event.target.value) })}
          />
          <small className="gset-hint">Evita disparos duplos no mesmo pad (padrão: 25 ms).</small>
        </label>

        <label className="gset-slider-block">
          <div className="gset-slider-top">
            <span>Velocity mínima</span>
            <strong>{settings.minVelocity}</strong>
          </div>
          <input
            type="range"
            min={1}
            max={40}
            step={1}
            aria-label="Velocity mínima MIDI"
            value={settings.minVelocity}
            onChange={(event) => onChange({ minVelocity: Number(event.target.value) })}
          />
          <small className="gset-hint">Ignora vibrações muito fracas abaixo desse limiar (padrão: 4).</small>
        </label>

        <label className="gset-toggle">
          <input
            type="checkbox"
            aria-label="Filtro anti-crosstalk"
            checked={settings.crosstalkFilter}
            onChange={(event) => onChange({ crosstalkFilter: event.target.checked })}
          />
          <span>
            <strong>Filtro anti-crosstalk</strong>
            <small>
              Suprime vibrações fracas entre pads vizinhos e chick acidental do pedal (notas esperadas na
              música são preservadas automaticamente).
            </small>
          </span>
        </label>
      </section>

      <HitTraceMidiSection />
    </div>
  );
}
