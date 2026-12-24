import { describe, expect, it } from "vitest";
import { createMemoryCustomSongsRepository } from "./customSongsStorage";
import { officialSongById } from "./catalog";
import { discardEditorSession, openForkSession, saveEditorSession } from "./session";
import type { StudioProfile } from "./types";

const profile: StudioProfile = { id: "p1", name: "Ana", experienceMode: "adult", themeId: "studio-light" };

describe("copy-on-save", () => {
  it("does not persist anything when an official or third-party song is opened and closed without saving", async () => {
    const repo = createMemoryCustomSongsRepository();
    const official = officialSongById("preset:groove_verso");
    expect(official).toBeTruthy();
    const session = openForkSession(official!, profile);
    expect(session.kind).toBe("fork");
    expect(session.chart.title).toContain("Minha versão");
    await discardEditorSession(repo, session);
    expect(await repo.list({ viewerProfileId: profile.id })).toEqual([]);

    await repo.put({
      id: "third",
      ownerProfileId: "other",
      ownerNameSnapshot: "Outro",
      visibility: "public",
      origin: "composed",
      createdAt: 1,
      updatedAt: 1,
      chart: official!.chart,
    });
    const third = {
      ...official!,
      id: "third",
      official: false,
      ownerProfileId: "other",
      ownerName: "Outro",
    };
    const fork = openForkSession(third, profile);
    await discardEditorSession(repo, fork);
    const remaining = await repo.list({ viewerProfileId: profile.id });
    expect(remaining).toHaveLength(1);
    expect(remaining[0]?.id).toBe("third");
  });

  it("creates the copy only after save", async () => {
    const repo = createMemoryCustomSongsRepository();
    const official = officialSongById("preset:groove_verso")!;
    const session = openForkSession(official, profile);
    const saved = await saveEditorSession(repo, session, profile, 10);
    expect(saved.origin).toBe("adjusted");
    expect(saved.sourceSongId).toBe(official.id);
    expect(await repo.get(saved.id)).not.toBeNull();
  });
});
