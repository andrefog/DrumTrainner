import { useEffect } from "react";
import { CloseIcon } from "../ui/toolIcons";
import { formatExcerptRange } from "./sliceChart";
import "./editScopeModal.css";

export type EditScopeChoice = "excerpt" | "full";

export type EditScopeModalProps = {
  songLabel: string;
  startBar: number;
  endBar: number;
  onSelect: (choice: EditScopeChoice) => void;
  onClose: () => void;
};

/**
 * Compact touch-friendly modal shown when opening the Studio Editor from a song
 * that has an active bar excerpt selection.
 */
export function EditScopeModal({
  songLabel,
  startBar,
  endBar,
  onSelect,
  onClose,
}: EditScopeModalProps) {
  const from = Math.max(0, Math.floor(Math.min(startBar, endBar)));
  const to = Math.max(from, Math.floor(Math.max(startBar, endBar)));
  const barCount = to - from + 1;
  const rangeLabel = formatExcerptRange(from, to);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    }
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [onClose]);

  return (
    <div
      className="studio-scope-backdrop"
      role="presentation"
      data-modal="edit-scope"
      onClick={onClose}
    >
      <div
        className="studio-scope-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="studio-scope-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="studio-scope-head">
          <h2 id="studio-scope-title">O que você quer abrir no Editor?</h2>
          <button
            type="button"
            className="studio-scope-close"
            aria-label="Fechar"
            title="Fechar"
            onClick={onClose}
          >
            <CloseIcon />
          </button>
        </header>

        <div className="studio-scope-options">
          <button
            type="button"
            className="studio-scope-option is-primary"
            data-scope-choice="excerpt"
            onClick={() => onSelect("excerpt")}
          >
            <strong>Apenas o trecho selecionado ({rangeLabel})</strong>
            <span>
              Cria um rascunho ajustado com {barCount}{" "}
              {barCount === 1 ? "compasso" : "compassos"} a partir do compasso 1.
            </span>
          </button>

          <button
            type="button"
            className="studio-scope-option"
            data-scope-choice="full"
            onClick={() => onSelect("full")}
          >
            <strong>Música inteira ({songLabel})</strong>
            <span>Abre a partitura completa posicionada no compasso {from + 1}.</span>
          </button>
        </div>

        <footer className="studio-scope-foot">
          <button type="button" className="studio-scope-cancel" onClick={onClose}>
            Cancelar
          </button>
        </footer>
      </div>
    </div>
  );
}
