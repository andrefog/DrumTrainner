import { useState } from "react";
import type { PlayerProfile } from "../learn/progress";
import type { ProgressStore } from "../learn/progress";
import { AVATAR_CHOICES, type ProfileKind } from "../profiles/prefs";

type Draft = { id: string | null; name: string; avatar: string; kind: ProfileKind };

const EMPTY: Draft = { id: null, name: "", avatar: "🥁", kind: "kid" };

export function ProfilePicker({
  players,
  activeId,
  store,
  onChange,
  onDone,
}: {
  players: PlayerProfile[];
  activeId: string | null;
  store: ProgressStore;
  onChange: () => void;
  onDone: () => void;
}) {
  const [draft, setDraft] = useState<Draft | null>(players.length ? null : EMPTY);
  const [error, setError] = useState("");
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  function save() {
    if (!draft) return;
    const result = draft.id
      ? store.patchAppearance(draft.id, { name: draft.name, avatar: draft.avatar, kind: draft.kind })
      : store.create(draft.name, { avatar: draft.avatar, kind: draft.kind });
    if (!result.ok) {
      setError(result.error === "long-name" ? "O nome ficou grande demais." : "Escreva um nome.");
      return;
    }
    setError("");
    setDraft(null);
    onChange();
  }

  return (
    <div className="who" data-screen="profiles">
      <h1>Quem vai tocar?</h1>
      <p className="who-lead">Escolha um perfil. Cada um guarda o tema, o modo e a última música.</p>
      <div className="who-grid">
        {players.map((player) => (
          <article key={player.id} className={`who-card${player.id === activeId ? " is-on" : ""}`}>
            <button type="button" className="who-play kid-card" onClick={() => { store.select(player.id); onChange(); onDone(); }}>
              <span className="who-avatar" aria-hidden="true">{player.avatar}</span>
              <strong>{player.name}</strong>
              <span className="who-kind">{player.kind === "kid" ? "Criança" : "Modo Pro"}</span>
            </button>
            <div className="who-actions">
              <button type="button" className="btn tiny" onClick={() => { setDraft({ id: player.id, name: player.name, avatar: player.avatar, kind: player.kind }); setError(""); }}>
                Editar
              </button>
              {pendingDelete === player.id ? (
                <button
                  type="button"
                  className="btn tiny"
                  onClick={() => {
                    store.delete(player.id);
                    setPendingDelete(null);
                    onChange();
                    if (store.players().length === 0) setDraft(EMPTY);
                  }}
                >
                  Sim, apagar
                </button>
              ) : (
                <button type="button" className="btn tiny" onClick={() => setPendingDelete(player.id)}>
                  Apagar
                </button>
              )}
            </div>
          </article>
        ))}
        <button type="button" className="who-card who-add kid-card" onClick={() => { setDraft(EMPTY); setError(""); }}>
          <span className="who-avatar" aria-hidden="true">+</span>
          <strong>Novo perfil</strong>
        </button>
      </div>
      {draft ? (
        <form
          className="who-form"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <h2>{draft.id ? "Editar perfil" : "Novo perfil"}</h2>
          <label>
            Nome
            <input value={draft.name} aria-label="Nome" maxLength={24} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
          </label>
          <div className="who-avatars" role="group" aria-label="Avatar">
            {AVATAR_CHOICES.map((avatar) => (
              <button key={avatar} type="button" className={draft.avatar === avatar ? "is-on" : ""} aria-pressed={draft.avatar === avatar} onClick={() => setDraft({ ...draft, avatar })}>
                {avatar}
              </button>
            ))}
          </div>
          <div className="choice-row" role="group" aria-label="Tipo de perfil">
            <button type="button" className={`choice${draft.kind === "kid" ? " is-on" : ""}`} aria-pressed={draft.kind === "kid"} onClick={() => setDraft({ ...draft, kind: "kid" })}>
              Criança
            </button>
            <button type="button" className={`choice${draft.kind === "adult" ? " is-on" : ""}`} aria-pressed={draft.kind === "adult"} onClick={() => setDraft({ ...draft, kind: "adult" })}>
              Adulto / Pro
            </button>
          </div>
          {error ? <p role="alert">{error}</p> : null}
          <div className="who-actions">
            <button type="submit" className="btn primary">Salvar</button>
            {players.length > 0 ? (
              <button type="button" className="btn" onClick={() => setDraft(null)}>Cancelar</button>
            ) : null}
          </div>
        </form>
      ) : null}
    </div>
  );
}
