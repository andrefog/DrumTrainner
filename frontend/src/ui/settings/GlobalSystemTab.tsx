import { useRef, useState } from "react";
import {
  SUPPORTED_LOCALES,
  sanitizeBackendUrl,
  type AppLocale,
  type GlobalSystemSettings,
} from "../../prefs/globalSettings";

export function GlobalSystemTab({
  settings,
  profileCount,
  onChange,
  onExportBackup,
  onImportBackup,
  onClearCache,
}: {
  settings: GlobalSystemSettings;
  profileCount: number;
  onChange: (patch: Partial<GlobalSystemSettings>) => void;
  onExportBackup: () => void;
  onImportBackup: (rawJson: string) => { ok: boolean; message: string };
  onClearCache: () => Promise<{ clearedStems: boolean; clearedModel: boolean }>;
}) {
  const importRef = useRef<HTMLInputElement>(null);
  const [statusMsg, setStatusMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [backendDraft, setBackendDraft] = useState(settings.backendUrl);

  async function handleFileChange(file: File) {
    try {
      const text = await file.text();
      const result = onImportBackup(text);
      setStatusMsg({ tone: result.ok ? "ok" : "error", text: result.message });
    } catch {
      setStatusMsg({ tone: "error", text: "Não foi possível ler o arquivo selecionado." });
    }
  }

  async function handleClearCache() {
    setClearing(true);
    try {
      const result = await onClearCache();
      setConfirmClear(false);
      setStatusMsg({
        tone: "ok",
        text:
          result.clearedStems || result.clearedModel
            ? "Cache local de separação de áudio limpo com sucesso."
            : "Nenhum item de cache encontrado para limpar.",
      });
    } finally {
      setClearing(false);
    }
  }

  function applyBackendUrl() {
    const clean = sanitizeBackendUrl(backendDraft);
    setBackendDraft(clean);
    onChange({ backendUrl: clean });
    setStatusMsg({
      tone: "ok",
      text: clean ? `URL do backend atualizada: ${clean}` : "Usando modo local padrão do navegador.",
    });
  }

  return (
    <div className="gset-panel" data-tab="system">
      <section className="gset-card">
        <h3 className="gset-card-title">Idioma do aplicativo</h3>
        <label className="gset-field">
          <span className="gset-field-label">Idioma da interface e notação localizada</span>
          <select
            className="gset-select"
            aria-label="Idioma do aplicativo"
            value={settings.locale}
            onChange={(event) => onChange({ locale: event.target.value as AppLocale })}
          >
            {SUPPORTED_LOCALES.map((loc) => (
              <option key={loc.id} value={loc.id} disabled={!loc.available}>
                {loc.label}
              </option>
            ))}
          </select>
        </label>
      </section>

      <section className="gset-card">
        <h3 className="gset-card-title">Backup e Restauração</h3>
        <p className="gset-card-sub">
          Exporte ou restaure todos os perfis ({profileCount}), progresso de aulas/treinos e configurações globais em um arquivo <code>.json</code>.
        </p>

        <div className="gset-action-row">
          <button
            type="button"
            className="gset-btn is-accent"
            onClick={() => {
              onExportBackup();
              setStatusMsg({ tone: "ok", text: "Backup .json exportado com sucesso." });
            }}
          >
            Exportar Backup (.json)
          </button>

          <button
            type="button"
            className="gset-btn"
            onClick={() => importRef.current?.click()}
          >
            Restaurar Backup (.json)
          </button>

          <input
            ref={importRef}
            type="file"
            hidden
            accept=".json,application/json"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void handleFileChange(file);
            }}
          />
        </div>
      </section>

      <section className="gset-card">
        <h3 className="gset-card-title">Backend / Armazenamento local</h3>
        <p className="gset-card-sub">
          Status: <strong className="is-ok">{settings.backendUrl ? "Servidor customizado" : "Local no navegador (offline-first)"}</strong>
        </p>

        <div className="gset-url-row">
          <input
            type="url"
            className="gset-input"
            aria-label="URL do backend local (opcional)"
            placeholder="Opcional: http://localhost:8000"
            value={backendDraft}
            onChange={(event) => setBackendDraft(event.target.value)}
          />
          <button type="button" className="gset-btn" onClick={applyBackendUrl}>
            Aplicar
          </button>
        </div>

        <div className="gset-divider" />

        <div className="gset-card-row">
          <div>
            <h4 className="gset-sub-title">Cache de separação de faixas</h4>
            <p className="gset-card-sub">Remove arquivos temporários de áudio separado sem apagar seus perfis.</p>
          </div>
          {confirmClear ? (
            <div className="gset-confirm-row">
              <button
                type="button"
                className="gset-btn is-danger"
                disabled={clearing}
                onClick={() => void handleClearCache()}
              >
                {clearing ? "Limpando…" : "Confirmar limpeza"}
              </button>
              <button type="button" className="gset-btn" onClick={() => setConfirmClear(false)}>
                Cancelar
              </button>
            </div>
          ) : (
            <button type="button" className="gset-btn" onClick={() => setConfirmClear(true)}>
              Limpar cache
            </button>
          )}
        </div>
      </section>

      {statusMsg ? (
        <p className={`gset-feedback is-${statusMsg.tone}`} role="status">
          {statusMsg.text}
        </p>
      ) : null}
    </div>
  );
}
