import { describe, expect, it } from "vitest";
import { createMemoryCustomSongsRepository } from "./customSongsStorage";
import { emptyChart, type CustomSongRecord } from "./types";

function record(partial: Partial<CustomSongRecord> & Pick<CustomSongRecord, "id" | "ownerProfileId" | "visibility">): CustomSongRecord {
  return {
    ownerNameSnapshot: partial.ownerProfileId,
    origin: "composed",
    createdAt: 1,
    updatedAt: 1,
    chart: emptyChart(partial.id),
    ...partial,
  };
}

describe("customSongsStorage", () => {
  it("supports CRUD and hides private songs from other profiles", async () => {
    const repo = createMemoryCustomSongsRepository();
    const mine = record({ id: "a", ownerProfileId: "p1", visibility: "private" });
    const shared = record({ id: "b", ownerProfileId: "p1", visibility: "public" });
    const theirs = record({ id: "c", ownerProfileId: "p2", visibility: "private" });
    await repo.put(mine);
    await repo.put(shared);
    await repo.put(theirs);

    expect((await repo.get("a"))?.id).toBe("a");
    const forP1 = await repo.list({ viewerProfileId: "p1" });
    expect(forP1.map((row) => row.id).sort()).toEqual(["a", "b"]);
    const forP2 = await repo.list({ viewerProfileId: "p2" });
    expect(forP2.map((row) => row.id).sort()).toEqual(["b", "c"]);

    await repo.put({ ...mine, chart: emptyChart("Atualizada"), updatedAt: 9 });
    expect((await repo.get("a"))?.chart.title).toBe("Atualizada");

    await repo.delete("a");
    expect(await repo.get("a")).toBeNull();
  });
});
