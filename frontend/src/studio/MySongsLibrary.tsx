import { useMemo, useRef, useState } from "react";
import { ThemeBackdrop } from "../theme/ThemeBackdrop";
import { useTheme } from "../theme/useTheme";
import { downloadChart, parseChartFile } from "./chartIo";
import {
  canEditSongInPlace,
  canExportSong,
  canForkToAdjust,
  canManageSong,
} from "./permissions";
import {
  ORIGIN_LABELS,
  type LibraryFilter,
  type LibrarySong,
  type SongVisibility,
  type StudioProfile,
} from "./types";

const FILTERS: ReadonlyArray<{ id: LibraryFilter; label: string }> = [
  { id: "all", label: "Todas" },
  { id: "mine", label: "Minhas criações" },
  { id: "adjusted", label: "Ajustadas" },
  { id: "public-others", label: "Públicas (outros perfis)" },
];

type Props = {
  profile: StudioProfile;
  experienceMode?: "kids" | "adult";
  songs: readonly LibrarySong[];
  officialSongs: readonly LibrarySong[];
  filter: LibraryFilter;
  error: string;
  onFilter: (filter: LibraryFilter) => void;
  onClose: () => void;
  onCreate: () => void;
  onImport: (file: File, visibility: SongVisibility) => Promise<void>;
  onPlay: (song: LibrarySong, loop: boolean) => void;
  onEdit: (song: LibrarySong) => void;
  onFork: (song: LibrarySong) => void;
  onToggleVisibility: (song: LibrarySong) => void;
  onDelete: (song: LibrarySong) => void;
};

export function MySongsLibrary({
  profile,
  experienceMode = "adult",
  songs,
  officialSongs,
  filter,
  error,
  onFilter,
  onClose,
  onCreate,
  onImport,
  onPlay,
  onEdit,
  onFork,
  onToggleVisibility,
  onDelete,
}: Props) {
  const { theme } = useTheme();
  const fileRef = useRef<HTMLInputElement>(null);
  const [importVisibility, setImportVisibility] = useState<SongVisibility>("private");
  const [pendingDelete, setPendingDelete] = useState<LibrarySong | null>(null);
  const [importError, setImportError] = useState("");
  const isKids = experienceMode === "kids";

  const visible = useMemo(() => songs, [songs]);

  async function handleFile(file: File) {
    setImportError("");
    const parsed = await parseChartFile(file);
    if (!parsed.ok) {
      setImportError(parsed.errors.join(" "));
      return;
    }
    await onImport(file, importVisibility);
  }

  return (
    <div className="studio-screen studio-library" data-screen="studio-library" data-experience-mode={experienceMode}>
      <ThemeBackdrop theme={theme} variant="gameplay" />
      <header className="studio-top">
        <button type="button" className="studio-btn" onClick={onClose}>
          ← Voltar
        </button>
        <h1>{isKids ? "Minhas Músicas" : "Estúdio · Minhas Músicas"}</h1>
      </header>

      <div className="studio-actions">
        <button type="button" className="studio-btn is-primary" onClick={onCreate}>
          + Nova música
        </button>
        <button type="button" className="studio-btn" onClick={() => fileRef.current?.click()}>
          Importar JSON
        </button>
        <label className="studio-inline">
          Importar como
          <select value={importVisibility} onChange={(event) => setImportVisibility(event.target.value as SongVisibility)}>
            <option value="private">Privada</option>
            <option value="public">Pública</option>
          </select>
        </label>
        <input
          ref={fileRef}
          type="file"
          hidden
          accept=".json,application/json"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void handleFile(file);
          }}
        />
      </div>

      <div className="studio-filters" role="tablist" aria-label="Filtros de Minhas Músicas">
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={filter === item.id}
            className={`studio-filter${filter === item.id ? " is-on" : ""}`}
            onClick={() => onFilter(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error || importError ? (
        <p className="studio-error" role="alert">
          {error || importError}
        </p>
      ) : null}

      <div className="studio-cards">
        {visible.length === 0 ? <p className="studio-empty">Nenhuma música neste filtro ainda.</p> : null}
        {visible.map((song) => (
          <SongCard
            key={song.id}
            song={song}
            profile={profile}
            onPlay={onPlay}
            onEdit={onEdit}
            onFork={onFork}
            onToggleVisibility={onToggleVisibility}
            onDelete={() => setPendingDelete(song)}
          />
        ))}
      </div>

      <section className="studio-official" aria-label="Músicas oficiais">
        <h2>Músicas oficiais</h2>
        <div className="studio-cards">
          {officialSongs.map((song) => (
            <SongCard
              key={song.id}
              song={song}
              profile={profile}
              onPlay={onPlay}
              onEdit={onEdit}
              onFork={onFork}
              onToggleVisibility={onToggleVisibility}
              onDelete={() => setPendingDelete(song)}
            />
          ))}
        </div>
      </section>

      {pendingDelete ? (
        <div className="studio-confirm" role="dialog" aria-label="Confirmar exclusão">
          <p>Excluir “{pendingDelete.title}”? Esta ação não pode ser desfeita.</p>
          <button
            type="button"
            className="studio-btn is-danger"
            onClick={() => {
              onDelete(pendingDelete);
              setPendingDelete(null);
            }}
          >
            Excluir
          </button>
          <button type="button" className="studio-btn" onClick={() => setPendingDelete(null)}>
            Cancelar
          </button>
        </div>
      ) : null}
    </div>
  );
}

function SongCard({
  song,
  profile,
  onPlay,
  onEdit,
  onFork,
  onToggleVisibility,
  onDelete,
}: {
  song: LibrarySong;
  profile: StudioProfile;
  onPlay: (song: LibrarySong, loop: boolean) => void;
  onEdit: (song: LibrarySong) => void;
  onFork: (song: LibrarySong) => void;
  onToggleVisibility: (song: LibrarySong) => void;
  onDelete: () => void;
}) {
  const ownedByOther = !song.official && song.ownerProfileId !== profile.id;
  return (
    <article className="studio-card">
      <h3>{song.title}</h3>
      <p className="studio-card-meta">
        {song.bpm} BPM · {song.barCount} {song.barCount === 1 ? "compasso" : "compassos"}
      </p>
      <p className="studio-badges">
        {song.origin ? <span className="studio-badge">{ORIGIN_LABELS[song.origin]}</span> : <span className="studio-badge">Oficial</span>}
        <span className="studio-badge">{song.visibility === "public" ? "Pública" : "Privada"}</span>
        {ownedByOther ? <span className="studio-badge">de {song.ownerName}</span> : null}
      </p>
      {song.sourceSongId ? (
        <p className="studio-source">
          Baseada em {song.sourceTitle || song.sourceOwnerNameSnapshot || "outra música"}
          {song.sourceOwnerNameSnapshot ? ` · ${song.sourceOwnerNameSnapshot}` : ""}
        </p>
      ) : null}
      <div className="studio-card-actions">
        <button type="button" className="studio-btn" onClick={() => onPlay(song, false)}>
          Tocar
        </button>
        <button type="button" className="studio-btn" onClick={() => onPlay(song, true)}>
          Treinar em loop
        </button>
        {canEditSongInPlace(profile, song) ? (
          <button type="button" className="studio-btn" onClick={() => onEdit(song)}>
            Editar
          </button>
        ) : null}
        {canForkToAdjust(profile, song) ? (
          <button type="button" className="studio-btn" onClick={() => onFork(song)}>
            Editar cópia
          </button>
        ) : null}
        {canExportSong(profile, song) ? (
          <button type="button" className="studio-btn" onClick={() => downloadChart(song.chart)}>
            Exportar JSON
          </button>
        ) : null}
        {canManageSong(profile, song) ? (
          <>
            <button type="button" className="studio-btn" onClick={() => onToggleVisibility(song)}>
              Alternar Privada/Pública
            </button>
            <button type="button" className="studio-btn is-danger" onClick={onDelete}>
              Excluir
            </button>
          </>
        ) : null}
      </div>
    </article>
  );
}
