import { chartBarCount, cloneChart, emptyChart, newSongId, type CustomSongRecord, type LibrarySong, type SongChart, type SongOrigin, type SongVisibility, type StudioProfile } from "./types";
import type { CustomSongsRepository } from "./customSongsStorage";
import { createEditorBaseline, type EditorSavedBaseline } from "./editorReturn";
import { canEditSongInPlace, canForkToAdjust } from "./permissions";
import { sliceChartByBars, type ResolvedActiveSongSource } from "./sliceChart";

export type EditorSessionKind = "create" | "edit-own" | "fork";

export type EditorSession = {
  kind: EditorSessionKind;
  recordId: string | null;
  chart: ReturnType<typeof cloneChart>;
  visibility: SongVisibility;
  origin: SongOrigin;
  sourceSongId?: string;
  sourceOwnerNameSnapshot?: string;
  sourceTitle: string;
  sourceAuthorLabel: string;
  /** Optional 0-based bar cursor to focus when opening the Editor. */
  initialBar?: number;
  /** Last saved baseline preserved across Testar no jogo -> Voltar ao editor. */
  savedBaseline?: EditorSavedBaseline;
};

function clampInitialBar(chart: SongChart, initialBar = 0): number {
  const maxBar = Math.max(0, chartBarCount(chart) - 1);
  if (!Number.isFinite(initialBar)) return 0;
  return Math.max(0, Math.min(maxBar, Math.floor(initialBar)));
}

export function createBlankSession(): EditorSession {
  return {
    kind: "create",
    recordId: null,
    chart: emptyChart("Nova música"),
    visibility: "private",
    origin: "composed",
    sourceTitle: "Nova música",
    sourceAuthorLabel: "",
    initialBar: 0,
  };
}

export function openOwnSongSession(record: CustomSongRecord, initialBar = 0): EditorSession {
  const chart = cloneChart(record.chart);
  return {
    kind: "edit-own",
    recordId: record.id,
    chart,
    visibility: record.visibility,
    origin: record.origin,
    sourceSongId: record.sourceSongId,
    sourceOwnerNameSnapshot: record.sourceOwnerNameSnapshot,
    sourceTitle: record.chart.title,
    sourceAuthorLabel: record.ownerNameSnapshot,
    initialBar: clampInitialBar(chart, initialBar),
  };
}

export function openPracticeForkSession(chart: ReturnType<typeof cloneChart>, title: string): EditorSession {
  const next = cloneChart(chart);
  next.title = `${title} (Minha versão)`;
  return {
    kind: "fork",
    recordId: null,
    chart: next,
    visibility: "private",
    origin: "adjusted",
    sourceSongId: `practice:${title}`,
    sourceTitle: title,
    sourceAuthorLabel: "o treino atual",
    initialBar: 0,
  };
}

export function openExcerptForkSession(
  source: ResolvedActiveSongSource,
  startBar: number,
  endBar: number,
): EditorSession {
  const sliced = sliceChartByBars(source.chart, startBar, endBar);
  return {
    kind: "fork",
    recordId: null,
    chart: sliced,
    visibility: "private",
    origin: "adjusted",
    sourceSongId: source.sourceSongId,
    sourceOwnerNameSnapshot: source.sourceOwnerNameSnapshot,
    sourceTitle: source.displayTitle,
    sourceAuthorLabel: source.sourceAuthorLabel,
    initialBar: 0,
  };
}

export function openFullSongEditorSession(
  source: ResolvedActiveSongSource,
  profile: StudioProfile,
  initialBar = 0,
): EditorSession {
  if (source.ownedRecord && source.ownedRecord.ownerProfileId === profile.id) {
    return openOwnSongSession(source.ownedRecord, initialBar);
  }
  const chart = cloneChart(source.chart);
  chart.title = `${source.title} (Minha versão)`;
  return {
    kind: "fork",
    recordId: null,
    chart,
    visibility: "private",
    origin: "adjusted",
    sourceSongId: source.sourceSongId,
    sourceOwnerNameSnapshot: source.sourceOwnerNameSnapshot,
    sourceTitle: source.displayTitle,
    sourceAuthorLabel: source.sourceAuthorLabel,
    initialBar: clampInitialBar(chart, initialBar),
  };
}

export function openForkSession(source: LibrarySong, _profile: StudioProfile, initialBar = 0): EditorSession {
  const chart = cloneChart(source.chart);
  chart.title = `${source.title} (Minha versão)`;
  const author = source.official ? "a música oficial" : source.ownerName || "outro perfil";
  return {
    kind: "fork",
    recordId: null,
    chart,
    visibility: "private",
    origin: "adjusted",
    sourceSongId: source.id,
    sourceOwnerNameSnapshot: source.official ? undefined : source.ownerName,
    sourceTitle: source.title,
    sourceAuthorLabel: author,
    initialBar: clampInitialBar(chart, initialBar),
  };
}

export function forkBannerText(session: EditorSession): string | null {
  if (session.kind !== "fork") return null;
  return `Editando como cópia — a versão original (${session.sourceAuthorLabel}) não será alterada. Ao salvar, sua cópia será criada em Minhas Músicas.`;
}

export function canOpenEditor(profile: StudioProfile, song: LibrarySong): "edit" | "fork" | null {
  if (canEditSongInPlace(profile, song)) return "edit";
  if (canForkToAdjust(profile, song)) return "fork";
  return null;
}

/** Closing without save must persist nothing — used by copy-on-save. */
export async function discardEditorSession(_repo: CustomSongsRepository, _session: EditorSession): Promise<void> {
  return;
}

export async function saveEditorSession(
  repo: CustomSongsRepository,
  session: EditorSession,
  profile: StudioProfile,
  now = Date.now(),
): Promise<CustomSongRecord> {
  if (!session.chart.title.trim()) {
    throw new Error("Informe um título para salvar a música.");
  }
  if (session.kind === "edit-own" && session.recordId) {
    const existing = await repo.get(session.recordId);
    if (!existing || existing.ownerProfileId !== profile.id) {
      throw new Error("Você só pode salvar músicas que criou.");
    }
    const updated: CustomSongRecord = {
      ...existing,
      ownerNameSnapshot: profile.name,
      visibility: session.visibility,
      updatedAt: now,
      chart: cloneChart(session.chart),
    };
    await repo.put(updated);
    return (await repo.get(updated.id)) ?? updated;
  }

  const record: CustomSongRecord = {
    id: newSongId(),
    ownerProfileId: profile.id,
    ownerNameSnapshot: profile.name,
    visibility: session.kind === "fork" ? "private" : session.visibility,
    origin: session.kind === "fork" ? "adjusted" : session.origin,
    createdAt: now,
    updatedAt: now,
    chart: cloneChart(session.chart),
  };
  if (session.kind === "fork") {
    record.visibility = session.visibility === "public" ? "public" : "private";
    if (session.sourceSongId) record.sourceSongId = session.sourceSongId;
    if (session.sourceOwnerNameSnapshot) record.sourceOwnerNameSnapshot = session.sourceOwnerNameSnapshot;
  }
  await repo.put(record);
  return (await repo.get(record.id)) ?? record;
}

/**
 * Transitions any saved session (new song, fork copy, or own song) into an owned session
 * with an updated baseline so subsequent saves update in-place and Voltar checks changes
 * relative to the last saved state.
 */
export function transitionSessionAfterSave(
  session: EditorSession,
  saved: CustomSongRecord,
): EditorSession {
  const chart = cloneChart(saved.chart);
  return {
    kind: "edit-own",
    recordId: saved.id,
    chart,
    visibility: saved.visibility,
    origin: saved.origin,
    sourceSongId: saved.sourceSongId,
    sourceOwnerNameSnapshot: saved.sourceOwnerNameSnapshot,
    sourceTitle: chart.title,
    sourceAuthorLabel: saved.ownerNameSnapshot,
    initialBar: session.initialBar ?? 0,
    savedBaseline: createEditorBaseline(chart, saved.visibility),
  };
}

export async function importChartAsSong(
  repo: CustomSongsRepository,
  profile: StudioProfile,
  chart: EditorSession["chart"],
  visibility: SongVisibility,
  now = Date.now(),
): Promise<CustomSongRecord> {
  const record: CustomSongRecord = {
    id: newSongId(),
    ownerProfileId: profile.id,
    ownerNameSnapshot: profile.name,
    visibility,
    origin: "imported",
    createdAt: now,
    updatedAt: now,
    chart: cloneChart(chart),
  };
  await repo.put(record);
  return record;
}
