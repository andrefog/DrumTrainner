import type { EditorSession } from "./session";

/** Navigation origin stored when the editor opens the game via Testar no jogo. */
export type ReturnToEditor = {
  songId: string | null;
  isDraft: boolean;
  session: EditorSession;
};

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
  return chartJson !== JSON.stringify(original.chart) || visibility !== original.visibility;
}
