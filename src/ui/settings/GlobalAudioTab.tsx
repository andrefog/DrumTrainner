import type { GlobalAudioSettings } from "../../prefs/globalSettings";

export function GlobalAudioTab({
  settings,
  onChange,
  onTestMetronome,
  onTestSound,
}: {
  settings: GlobalAudioSettings;
  onChange: (patch: Partial<GlobalAudioSettings>) => void;
  onTestMetronome: () => void;
  onTestSound?: () => void;
}) {
  const pct = (value: number) => `${Math.round(value * 100)}%`;

  return (
    <div className="gset-panel" data-tab="audio">
      <section className="gset-card">
        <div className="gset-card-head">
          <div>
            <h3 className="gset-card-title">Offset de latência</h3>
            <p className="gset-card-sub">Compensa atraso entre áudio do computador e linha de acerto.</p>
          </div>
          <button type="button" className="gset-btn" onClick={onTestMetronome}>
            Testar metrônomo
          </button>
        </div>

        <label className="gset-slider-block">
          <div className="gset-slider-top">
            <span>Compensação</span>
            <strong>{settings.latencyMs > 0 ? `+${settings.latencyMs}` : settings.latencyMs} ms</strong>
          </div>
          <input
            type="range"
            min={-150}
            max={150}
            step={5}
            aria-label="Offset de latência em ms"
            value={settings.latencyMs}
            onChange={(event) => onChange({ latencyMs: Number(event.target.value) })}
          />
        </label>

        <div className="gset-stepper-row">
          <button
            type="button"
            className="gset-btn is-compact"
            onClick={() => onChange({ latencyMs: Math.max(-150, settings.latencyMs - 5) })}
          >
            −5 ms
          </button>
          <button
            type="button"
            className="gset-btn is-compact"
            onClick={() => onChange({ latencyMs: 0 })}
          >
            Zerar (0 ms)
          </button>
          <button
            type="button"
            className="gset-btn is-compact"
            onClick={() => onChange({ latencyMs: Math.min(150, settings.latencyMs + 5) })}
          >
            +5 ms
          </button>
        </div>
      </section>

      <section className="gset-card">
        <div className="gset-card-head">
          <div>
            <h3 className="gset-card-title">Mixer global</h3>
            <p className="gset-card-sub">Volumes independentes compartilhados por todos os perfis.</p>
          </div>
          {onTestSound ? (
            <button type="button" className="gset-btn" onClick={onTestSound}>
              Testar som
            </button>
          ) : null}
        </div>

        <label className="gset-slider-block">
          <div className="gset-slider-top">
            <span>Master</span>
            <strong>{pct(settings.masterVolume)}</strong>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            aria-label="Volume Master"
            value={Math.round(settings.masterVolume * 100)}
            onChange={(event) => onChange({ masterVolume: Number(event.target.value) / 100 })}
          />
        </label>

        <label className="gset-slider-block">
          <div className="gset-slider-top">
            <span>Música de fundo</span>
            <strong>{pct(settings.backingVolume)}</strong>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            aria-label="Volume da música de fundo"
            value={Math.round(settings.backingVolume * 100)}
            onChange={(event) => onChange({ backingVolume: Number(event.target.value) / 100 })}
          />
        </label>

        <label className="gset-slider-block">
          <div className="gset-slider-top">
            <span>Metrônomo</span>
            <strong>{pct(settings.metronomeVolume)}</strong>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            aria-label="Volume do metrônomo"
            value={Math.round(settings.metronomeVolume * 100)}
            onChange={(event) => onChange({ metronomeVolume: Number(event.target.value) / 100 })}
          />
        </label>

        <label className="gset-slider-block">
          <div className="gset-slider-top">
            <span>Som interno dos pads</span>
            <strong>{settings.muteInternalPads ? "Silenciado" : pct(settings.padVolume)}</strong>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            disabled={settings.muteInternalPads}
            aria-label="Volume do som interno dos pads"
            value={Math.round(settings.padVolume * 100)}
            onChange={(event) => onChange({ padVolume: Number(event.target.value) / 100 })}
          />
        </label>

        <label className="gset-toggle">
          <input
            type="checkbox"
            checked={settings.muteInternalPads}
            onChange={(event) => onChange({ muteInternalPads: event.target.checked })}
          />
          <span>
            <strong>Silenciar som interno dos pads</strong>
            <small>Ative quando ouvir o som direto do módulo da bateria (ex.: Alesis Nitro Pro), evitando som duplo.</small>
          </span>
        </label>
      </section>

      <section className="gset-card">
        <div className="gset-card-head">
          <div>
            <h3 className="gset-card-title">Som da bateria</h3>
            <p className="gset-card-sub">
              Samples acústicos com fallback automático para o sintetizador quando não houver arquivos carregados.
            </p>
          </div>
        </div>

        <div className="gset-segmented" role="radiogroup" aria-label="Tipo de som da bateria">
          <button
            type="button"
            role="radio"
            aria-checked={settings.drumKitMode === "acoustic"}
            className={`gset-seg-btn${settings.drumKitMode === "acoustic" ? " is-active" : ""}`}
            title="Usar samples acústicos com fallback automático para o sintetizador"
            onClick={() => onChange({ drumKitMode: "acoustic" })}
          >
            Kit Acústico
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={settings.drumKitMode === "synth"}
            className={`gset-seg-btn${settings.drumKitMode === "synth" ? " is-active" : ""}`}
            title="Usar apenas o sintetizador Web Audio"
            onClick={() => onChange({ drumKitMode: "synth" })}
          >
            Sintetizado
          </button>
        </div>

        <label className="gset-slider-block">
          <div className="gset-slider-top">
            <span>Ambiência (Sala)</span>
            <strong>{pct(settings.roomAmbience)}</strong>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            aria-label="Ambiência (Sala)"
            title="Ambiência (Sala)"
            value={Math.round(settings.roomAmbience * 100)}
            onChange={(event) => onChange({ roomAmbience: Number(event.target.value) / 100 })}
          />
        </label>
      </section>
    </div>
  );
}
