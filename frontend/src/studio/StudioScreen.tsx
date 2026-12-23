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
  initialSession?: EditorSession | null;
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
  initialSession = null,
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
  const [filter, setFilter] = useState<LibraryFilter>("all");
  const [session, setSession] = useState<EditorSession | null>(initialSession);
  const [error, setError] = useState("");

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
    setSession(null);
    await reload();
  }

  async function handleSave(next: EditorSession): Promise<EditorSession> {
    const saved = await saveEditorSession(repo, next, profile);
    const savedSession = transitionSessionAfterSave(next, saved);
    setSession(savedSession);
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

  function openSongEditor(song: LibrarySong) {
    if (canEditSongInPlace(profile, song) && song.record) {
      setSession(openOwnSongSession(song.record));
      return;
    }
    if (canForkToAdjust(profile, song)) {
      setSession(openForkSession(song, profile));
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
        onCreate={() => setSession(createBlankSession())}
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
