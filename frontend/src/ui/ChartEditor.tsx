import "../styles/editor.css";
import { useState } from "react";
import { documentFromSong } from "../editor/document";
import type { EditorDoc } from "../editor/types";
import type { PieceColors } from "../pieces/colors";
import type { Song } from "../song/types";
import { EditorWorkspace } from "./EditorWorkspace";
import { ExerciseForm } from "./ExerciseForm";
import { BackIcon } from "./toolIcons";

type Props = {
  source: Song | null;
  backingUrl: string | null;
  canKeepAudio: boolean;
  colors: PieceColors;
  onClose: () => void;
  onTest: (song: Song, keepAudio: boolean) => void;
  onSave: (song: Song, keepAudio: boolean) => void;
};

export function ChartEditor({ source, backingUrl, canKeepAudio, colors, onClose, onTest, onSave }: Props) {
  const [formOpen, setFormOpen] = useState(!source);
  const [origin, setOrigin] = useState<"current" | "fresh">(source ? "current" : "fresh");
  const [doc, setDoc] = useState<EditorDoc | null>(() => (source ? documentFromSong(source) : null));
  const [token, setToken] = useState(0);

  function editCurrent() {
    if (!source) return;
    setOrigin("current");
    setDoc(documentFromSong(source));
    setToken((value) => value + 1);
    setFormOpen(false);
  }

  function create(next: EditorDoc) {
    setOrigin("fresh");
    setDoc(next);
    setToken((value) => value + 1);
    setFormOpen(false);
  }

  return (
    <div className="editor-shell">
      <header className="editor-top">
        <div className="brand">Editor de chart</div>
        <button type="button" className="btn icon-action-btn" aria-label="Voltar ao treino" title="Voltar ao treino" onClick={onClose}>
          <BackIcon />
        </button>
      </header>
      <div className="editor-modes" role="group" aria-label="Como começar">
        <button type="button" className="btn" disabled={!source} onClick={editCurrent}>
          Editar chart atual
        </button>
        <button type="button" className={`btn${formOpen ? " active-mode" : ""}`} onClick={() => setFormOpen(true)}>
          Criar exercício
        </button>
        {source && !formOpen && origin === "current" && (
          <span className="editor-hint">{source.artist ? `${source.artist} — ${source.title}` : source.title}</span>
        )}
      </div>
      {formOpen && <ExerciseForm onCreate={create} onCancel={doc ? () => setFormOpen(false) : undefined} />}
      {doc && (
        <div hidden={formOpen}>
          <EditorWorkspace
            key={token}
            initial={doc}
            backingUrl={backingUrl}
            preserveAudio={origin === "current" && canKeepAudio}
            active={!formOpen}
            colors={colors}
            onTest={onTest}
            onSave={onSave}
          />
        </div>
      )}
    </div>
  );
}
