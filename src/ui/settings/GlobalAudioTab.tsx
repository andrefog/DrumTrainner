import { useState } from "react";
import {
  AUDIO_LATENCY_MAX_MS,
  AUDIO_LATENCY_MIN_MS,
  AUDIO_OUTPUT_PROFILES,
  AUDIO_OUTPUT_PROFILE_META,
  formatOutputProfileBadge,
  type AudioOutputProfileId,
} from "../../audio/outputLatency";
import { defaultMixerVolumesPatch, type GlobalAudioSettings } from "../../prefs/globalSettings";
import { OffsetMsControl } from "../OffsetMsControl";
import { LatencyCalibrator, type CalibrationHost } from "./LatencyCalibrator";

export function GlobalAudioTab({
  settings,
  onChange,
  onTestMetronome,
  onTestSound,
  calibrationHost,
}: {
  settings: GlobalAudioSettings;
  onChange: (patch: Partial<GlobalAudioSettings>) => void;
  onTestMetronome: () => void;
  onTestSound?: () => void;
  calibrationHost?: CalibrationHost;
}) {
  const [calibrating, setCalibrating] = useState(false);
  const [browserRefresh, setBrowserRefresh] = useState(0);

  const pct = (value: number) => `${Math.round(value * 100)}%`;
  const activeProfile: AudioOutputProfileId = settings.outputProfile;
  const activeMeta = AUDIO_OUTPUT_PROFILE_META[activeProfile];
  const activeLatency = settings.latencyMs;

  void browserRefresh;
  const browserLatency = calibrationHost?.getBrowserLatencyInfo() ?? null;

  const setProfile = (profile: AudioOutputProfileId) => {
    setCalibrating(false);
    onChange({ outputProfile: profile });
  };

  const setActiveLatency = (nextMs: number) => {
    const clamped = Math.round(Math.min(AUDIO_LATENCY_MAX_MS, Math.max(AUDIO_LATENCY_MIN_MS, nextMs)));
    onChange({ latencyMs: clamped });
  };

  return (
    <div className="gset-panel" data-tab="audio">
      <section className="gset-card">
        <div className="gset-card-head">
          <div>
            <h3 className="gset-card-title">Saída de áudio e latência</h3>
            <p className="gset-card-sub">
              Configuração global salva neste aparelho. O deslocamento de “Sincronizar áudio” continua salvo por música.
            </p>
          </div>
          <span className={`gset-output-pill is-${activeProfile}`} data-output-profile={activeProfile}>
            {formatOutputProfileBadge(activeProfile, activeLatency)}
          </span>
        </div>

        <div className="gset-output-profiles" role="radiogroup" aria-label="Perfil de saída de áudio">
          {AUDIO_OUTPUT_PROFILES.map((profileId) => {
            const meta = AUDIO_OUTPUT_PROFILE_META[profileId];
            const selected = activeProfile === profileId;
            const storedMs = settings.outputLatencyByProfile[profileId];
            return (
              <button
                key={profileId}
                type="button"
                role="radio"
                aria-checked={selected}
                className={`gset-profile-card${selected ? " is-active" : ""}`}
                onClick={() => setProfile(profileId)}
              >
                <span className="gset-profile-card-top">
                  <strong>{meta.label}</strong>
                  <span className="gset-profile-ms">
                    {profileId === "bluetooth" ? `~${storedMs} ms` : `${storedMs} ms`}
                  </span>
                </span>
                <small>{meta.description}</small>
              </button>
            );
          })}
        </div>

        <OffsetMsControl
          label={`Compensação (${activeMeta.label})`}
          ariaLabel="Compensação de latência da saída em milissegundos"
          value={activeLatency}
          min={AUDIO_LATENCY_MIN_MS}
          max={AUDIO_LATENCY_MAX_MS}
          resetValue={activeMeta.defaultLatencyMs}
          resetLabel={activeMeta.defaultLatencyMs === 0 ? "Zerar" : `Padrão (${activeMeta.defaultLatencyMs})`}
          onChange={setActiveLatency}
          headerAction={
            <>
              {calibrationHost ? (
                <button
                  type="button"
                  className={`gset-btn${calibrating ? "" : " is-accent"}`}
                  aria-expanded={calibrating}
                  onClick={() => setCalibrating((prev) => !prev)}
                >
                  {calibrating ? "Fechar calibrador" : "Calibrar"}
                </button>
              ) : null}
              <button
                type="button"
                className="gset-btn"
                onClick={() => {
                  onTestMetronome();
                  setBrowserRefresh((n) => n + 1);
                }}
              >
                Testar metrônomo
              </button>
            </>
          }
        />

        {calibrating && calibrationHost ? (
          <LatencyCalibrator
            profile={activeProfile}
            currentLatencyMs={activeLatency}
            host={calibrationHost}
            onApply={(suggestedMs) => setActiveLatency(suggestedMs)}
            onClose={() => setCalibrating(false)}
          />
        ) : null}

        <p className="gset-browser-latency" role="note">
          <strong>Referência do navegador:</strong>{" "}
          {browserLatency?.supported && browserLatency.totalMs != null
            ? `${browserLatency.totalMs} ms (saída ${browserLatency.outputMs ?? 0} ms + base ${browserLatency.baseMs ?? 0} ms).`
            : "indisponível ou áudio ainda não iniciado."}
          {" "}
          Usamos sempre o valor do perfil acima como compensação principal, pois o Bluetooth raramente reporta o atraso real ao navegador.
        </p>

        <div className="gset-divider" />

        <label className="gset-toggle">
          <input
            type="checkbox"
            checked={settings.muteInternalPads}
            onChange={(event) => onChange({ muteInternalPads: event.target.checked })}
          />
          <span>
            <strong>Desligar retorno sonoro dos pads no app (usar som do módulo)</strong>
            <small>
              Ativado por padrão no modo Bluetooth para evitar atraso dobrado dos pads. Mantém a música de fundo, stems e samples pré-agendados da faixa intactos.
            </small>
          </span>
        </label>

        <label className="gset-toggle">
          <input
            type="checkbox"
            checked={settings.sessionSyncOnFirstPlay}
            onChange={(event) => onChange({ sessionSyncOnFirstPlay: event.target.checked })}
          />
          <span>
            <strong>Pedir sincronia na 1ª música da sessão</strong>
            <small>
              Executa a contagem rápida 1-2-3-4 ao dar Play pela primeira vez neste perfil (ligado por padrão no Bluetooth, opcional no Cabo P2).
            </small>
          </span>
        </label>
      </section>

      <section className="gset-card">
        <div className="gset-card-head">
          <div>
            <h3 className="gset-card-title">Mixer global</h3>
            <p className="gset-card-sub">Volumes independentes compartilhados por todos os perfis.</p>
          </div>
          <div className="gset-inline-actions">
            {onTestSound ? (
              <button type="button" className="gset-btn" onClick={onTestSound}>
                Testar som
              </button>
            ) : null}
            <button
              type="button"
              className="gset-btn"
              onClick={() => onChange(defaultMixerVolumesPatch())}
            >
              Restaurar volumes
            </button>
          </div>
        </div>

        <div className="gset-slider-block">
          <div className="gset-slider-top">
            <span>Volume Mestre</span>
            <div className="gset-inline-actions">
              <strong>{settings.masterMuted ? "Mudo" : pct(settings.masterVolume)}</strong>
              <button
                type="button"
                className={`gset-btn${settings.masterMuted ? " is-danger" : ""}`}
                aria-pressed={settings.masterMuted}
                onClick={() => onChange({ masterMuted: !settings.masterMuted })}
              >
                {settings.masterMuted ? "Desmutar" : "Silenciar"}
              </button>
            </div>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            aria-label="Volume Master"
            value={settings.masterMuted ? 0 : Math.round(settings.masterVolume * 100)}
            onChange={(event) => {
              const nextVol = Number(event.target.value) / 100;
              onChange({
                masterVolume: nextVol,
                ...(nextVol > 0 && settings.masterMuted ? { masterMuted: false } : {}),
              });
            }}
          />
        </div>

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
