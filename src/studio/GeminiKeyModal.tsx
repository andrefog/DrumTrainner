import { useEffect, useState } from "react";
import { CloseIcon, SaveIcon, TrashIcon } from "../ui/toolIcons";
import { clearGeminiApiKey, hasGeminiApiKey, readGeminiApiKey, saveGeminiApiKey } from "./geminiKeyStorage";
import { GEMINI_SHEET_MODEL } from "./geminiSheet";

export function GeminiKeyModal({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved?: () => void;
}) {
  const [value, setValue] = useState(() => readGeminiApiKey() ?? "");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const saved = hasGeminiApiKey();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented) return;
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  function handleSave() {
    const result = saveGeminiApiKey(value);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError("");
    onSaved?.();
    onClose();
  }

  function handleRemove() {
    clearGeminiApiKey();
    setValue("");
    setError("");
    onSaved?.();
  }

  return (
    <div
      className="studio-key-backdrop"
      role="presentation"
      onClick={onClose}
    >
      <div
        className="studio-key-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="gemini-key-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="studio-key-header">
          <h2 id="gemini-key-title">Configurar chave gratuita do Gemini</h2>
          <button
            type="button"
            className="studio-btn studio-icon-btn"
            aria-label="Fechar"
            title="Fechar"
            onClick={onClose}
          >
            <CloseIcon />
          </button>
        </div>
        <p className="studio-key-intro">
          A chave é usada apenas pelo seu navegador para ler imagens de partitura com o modelo{" "}
          <code>{GEMINI_SHEET_MODEL}</code>. Arquivos JSON, MIDI e MusicXML funcionam sem chave.
          Ela fica salva localmente somente neste navegador, e o nível gratuito do Google AI Studio não exige cartão.
        </p>
        <ol className="studio-key-steps">
          <li>
            Acesse o{" "}
            <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">
              Google AI Studio
            </a>
            .
          </li>
          <li>Faça login com sua conta Google, clique em “Create API key” (Criar chave de API) e selecione ou crie um projeto.</li>
          <li>Copie a chave gerada (começa com AIza…) e cole no campo abaixo.</li>
        </ol>
        <label className="studio-key-field">
          Chave do Gemini
          <span className="studio-key-input-row">
            <input
              type={visible ? "text" : "password"}
              value={value}
              autoComplete="off"
              spellCheck={false}
              placeholder="Cole sua chave do Google AI Studio"
              onChange={(event) => setValue(event.target.value)}
            />
            <button type="button" className="studio-btn" onClick={() => setVisible((current) => !current)}>
              {visible ? "Ocultar" : "Mostrar"}
            </button>
          </span>
        </label>
        {error ? (
          <p className="studio-error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="studio-key-actions">
          <button type="button" className="studio-btn is-primary" onClick={handleSave}>
            <SaveIcon />
            <span>Salvar chave</span>
          </button>
          {saved ? (
            <button type="button" className="studio-btn is-danger" onClick={handleRemove}>
              <TrashIcon />
              <span>Remover chave</span>
            </button>
          ) : null}
          <button type="button" className="studio-btn" onClick={onClose}>
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
