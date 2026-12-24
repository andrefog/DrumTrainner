import { useCallback, useEffect, useMemo, useState } from "react";
import type { ExperienceMode } from "../theme/types";
import { useTheme } from "../theme/useTheme";
import type { GameEngine } from "../engine/GameEngine";
import type { PieceColors } from "../pieces/colors";
import { ToastMessage } from "../ui/ToastMessage";
import { useToastNotice } from "../ui/useToastNotice";
import { createReturnToEditor, type ReturnToEditor } from "./editorReturn";
import { parseStudioImportFile } from "./importFile";
import { buildLibrarySongs, matchesLibraryFilter, recordToLibrarySong } from "./catalog";
import { getDefaultCustomSongsRepository, type CustomSongsRepository } from "./customSongsStorage";
import { MySongsLibrary } from "./MySongsLibrary";
import { canEditSongInPlace, canForkToAdjust, canManageSong } from "./permissions";
import {
  createBlankSession,
  discardEditorSession,
  importChartAsSong,
  openForkSession,
  openOwnSongSession,
  saveEditorSession,
  transitionSessionAfterSave,
  type EditorSession,
} from "./session";
import { SongEditor } from "./SongEditor";
import type { CustomSongRecord, LibraryFilter, LibrarySong, SongChart, SongVisibility, StudioProfile } from "./types";
import "./studio.css";

type Props = {
  profile: StudioProfile;
  experienceMode: ExperienceMode;
  extraStageUnlocked?: boolean;
  repository?: CustomSongsRepository;
  /** Controlled view mode driven by the app navigation stack (`"auto"` preserves standalone behavior). */
  view?: "auto" | "library" | "editor";
  initialSession?: EditorSession | null;
  controlledFilter?: LibraryFilter;
  onFilterChange?: (filter: LibraryFilter) => void;
  onOpenEditorSession?: (session: EditorSession) => void;
  onSessionSaved?: (session: EditorSession) => void;
  engine?: GameEngine;
  colors?: PieceColors;
  colored?: boolean;
  onColored?: (next: boolean) => void;
  onClose: () => void;
  onPlayChart: (chart: SongChart, loop: boolean, song: LibrarySong | null, editorReturn?: ReturnToEditor) => void;
};

export function StudioScreen({
  profile,
  experienceMode,
  extraStageUnlocked = false,
  repository,
  view = "auto",
  initialSession = null,
  controlledFilter,
  onFilterChange,
  onOpenEditorSession,
  onSessionSaved,
  engine,
  colors,
  colored,
  onColored,
  onClose,
  onPlayChart,
}: Props) {
  const { theme } = useTheme();
  const toast = useToastNotice();
  const repo = repository ?? getDefaultCustomSongsRepository();
  const [records, setRecords] = useState<CustomSongRecord[]>([]);
  const [localFilter, setLocalFilter] = useState<LibraryFilter>(controlledFilter ?? "all");
  const [localSession, setLocalSession] = useState<EditorSession | null>(initialSession);
  const [error, setError] = useState("");
  const filter = controlledFilter ?? localFilter;
  const setFilter = (next: LibraryFilter) => {
    setLocalFilter(next);
    onFilterChange?.(next);
  };
  const session = view === "editor" ? (localSession ?? initialSession) : view === "library" ? null : localSession;

  const reload = useCallback(async () => {
    const list = await repo.list({ viewerProfileId: profile.id });
    setRecords(list);
  }, [profile.id, repo]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const librarySongs = useMemo(() => {
    const built = buildLibrarySongs(records, profile, experienceMode, false, extraStageUnlocked);
    return built.filter((song) => matchesLibraryFilter(song, profile, filter));
  }, [records, profile, experienceMode, extraStageUnlocked, filter]);

  async function closeEditor() {
    if (session) await discardEditorSession(repo, session);
    if (view === "editor") {
      onClose();
      return;
    }
    setLocalSession(null);
    await reload();
  }

  async function handleSave(next: EditorSession): Promise<EditorSession> {
    const saved = await saveEditorSession(repo, next, profile);
    const savedSession = transitionSessionAfterSave(next, saved);
    setLocalSession(savedSession);
    onSessionSaved?.(savedSession);
    if (!matchesLibraryFilter(recordToLibrarySong(saved), profile, filter)) {
      setFilter("all");
    }
    await reload();
    toast.show("Música salva em Minhas Músicas.");
    return savedSession;
  }

  async function handleImport(file: File, visibility: SongVisibility) {
    const parsed = await parseStudioImportFile(file);
    if (!parsed.ok) {
      setError(parsed.errors.join(" "));
      return;
    }
    await importChartAsSong(repo, profile, parsed.chart, visibility);
    setError("");
    await reload();
  }

  function openEditorTarget(nextSession: EditorSession) {
    if (onOpenEditorSession) {
      onOpenEditorSession(nextSession);
      return;
    }
    setLocalSession(nextSession);
  }

  function openSongEditor(song: LibrarySong) {
    if (canEditSongInPlace(profile, song) && song.record) {
      openEditorTarget(openOwnSongSession(song.record));
      return;
    }
    if (canForkToAdjust(profile, song)) {
      openEditorTarget(openForkSession(song, profile));
    }
  }

  async function toggleVisibility(song: LibrarySong) {
    if (!song.record || !canManageSong(profile, song)) return;
    await repo.put({
      ...song.record,
      visibility: song.record.visibility === "public" ? "private" : "public",
      updatedAt: Date.now(),
    });
    await reload();
  }

  async function deleteSong(song: LibrarySong) {
    if (!song.record || !canManageSong(profile, song)) return;
    await repo.delete(song.record.id);
    await reload();
  }

  if (session) {
    return (
      <>
        <SongEditor
          session={session}
          experienceMode={experienceMode}
          engine={engine}
          colors={colors}
          colored={colored}
          onColored={onColored}
          onClose={() => void closeEditor()}
          onSave={handleSave}
          onPlayInGame={({ chart, session: liveSession, dirty }) => onPlayChart(
            chart,
            false,
            liveSession.recordId ? recordToLibrarySong({
              id: liveSession.recordId,
              ownerProfileId: profile.id,
              ownerNameSnapshot: profile.name,
              visibility: liveSession.visibility,
              origin: liveSession.origin,
              createdAt: 0,
              updatedAt: 0,
              chart,
            }) : null,
            createReturnToEditor(liveSession, dirty || liveSession.recordId == null),
          )}
        />
        <ToastMessage message={toast.message} theme={theme.id} onDismiss={toast.dismiss} />
      </>
    );
  }

  return (
    <>
      <MySongsLibrary
        profile={profile}
        experienceMode={experienceMode}
        songs={librarySongs}
        filter={filter}
        error={error}
        onFilter={setFilter}
        onClose={onClose}
        onCreate={() => openEditorTarget(createBlankSession())}
        onImport={handleImport}
        onPlay={(song, loop) => onPlayChart(song.chart, loop, song)}
        onEdit={openSongEditor}
        onFork={openSongEditor}
        onToggleVisibility={(song) => void toggleVisibility(song)}
        onDelete={(song) => void deleteSong(song)}
      />
      <ToastMessage message={toast.message} theme={theme.id} onDismiss={toast.dismiss} />
    </>
  );
}
