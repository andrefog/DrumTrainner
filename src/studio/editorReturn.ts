import type { EditorSession } from "./session";
import type { SongChart, SongVisibility } from "./types";

/** Snapshot of the last saved (or initial opened) editor state for dirty tracking. */
export type EditorSavedBaseline = {
  chartJson: string;
  visibility: SongVisibility;
};

/** Navigation origin stored when the editor opens the game via Testar no jogo. */
export type ReturnToEditor = {
  songId: string | null;
  isDraft: boolean;
  session: EditorSession;
};

export type EditorBackAction = "close" | "prompt";
export type UnsavedLeaveChoice = "save" | "discard" | "cancel";

export function createEditorBaseline(
  chart: SongChart,
  visibility: SongVisibility,
): EditorSavedBaseline {
  return {
    chartJson: JSON.stringify(chart),
    visibility,
  };
}

export function resolveSessionBaseline(session: EditorSession): EditorSavedBaseline {
  return session.savedBaseline ?? createEditorBaseline(session.chart, session.visibility);
}

export function isEditorDirty(
  baseline: EditorSavedBaseline,
  chart: SongChart,
  visibility: SongVisibility,
): boolean {
  return JSON.stringify(chart) !== baseline.chartJson || visibility !== baseline.visibility;
}

export function decideEditorBackAction(dirty: boolean): EditorBackAction {
  return dirty ? "prompt" : "close";
}

export async function resolveUnsavedLeaveChoice(
  choice: UnsavedLeaveChoice,
  actions: {
    save: () => Promise<boolean>;
    close: () => void;
    dismiss: () => void;
  },
): Promise<void> {
  if (choice === "cancel") {
    actions.dismiss();
    return;
  }
  if (choice === "discard") {
    actions.dismiss();
    actions.close();
    return;
  }
  const saved = await actions.save();
  actions.dismiss();
  if (saved) actions.close();
}

export function createReturnToEditor(session: EditorSession, isDraft: boolean): ReturnToEditor {
  return {
    songId: session.recordId ?? session.sourceSongId ?? null,
    isDraft,
    session,
  };
}

export function editorSessionIsDirty(
  original: EditorSession,
  chartJson: string,
  visibility: EditorSession["visibility"],
): boolean {
  const baseline = resolveSessionBaseline(original);
  return chartJson !== baseline.chartJson || visibility !== baseline.visibility;
}
