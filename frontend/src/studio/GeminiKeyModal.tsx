import { useState } from "react";
import { clearGeminiApiKey, hasGeminiApiKey, readGeminiApiKey, saveGeminiApiKey } from "./geminiKeyStorage";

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
    <div className="studio-confirm studio-key-modal" role="dialog" aria-labelledby="gemini-key-title">
      <h2 id="gemini-key-title">Configurar chave gratuita do Gemini</h2>
      <p>
        A chave só é usada para ler imagens de partitura. JSON, MIDI e MusicXML funcionam sem chave.
        Ela fica salva apenas neste navegador, e o plano gratuito do Google AI Studio não pede cartão.
      </p>
      <ol className="studio-key-steps">
        <li>
          Acesse o{" "}
          <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">
            Google AI Studio
          </a>
          .
        </li>
        <li>Faça login com sua conta Google e clique em “Create API key” (Criar chave de API).</li>
        <li>Copie a chave gerada e cole no campo abaixo.</li>
      </ol>
      <label className="studio-key-field">
        Chave do Gemini
        <span className="studio-key-input-row">
          <input
            type={visible ? "text" : "password"}
            value={value}
            autoComplete="off"
            spellCheck={false}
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
      <div className="studio-actions">
        <button type="button" className="studio-btn is-primary" onClick={handleSave}>
          Salvar chave
        </button>
        {saved ? (
          <button type="button" className="studio-btn is-danger" onClick={handleRemove}>
            Remover chave
          </button>
        ) : null}
        <button type="button" className="studio-btn" onClick={onClose}>
          Fechar
        </button>
      </div>
    </div>
  );
}
