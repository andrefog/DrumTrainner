import { describe, expect, it } from "vitest";
import { decideAutoSeparate, isLoneFullMix } from "./autoSeparate";
import { reuseCachedStems } from "./cacheReuse";

describe("on-demand separation & cached stem restore", () => {
  it("never starts automatic separation for an uncached song, even when a partial checkpoint exists", () => {
    expect(isLoneFullMix(["mix"])).toBe(true);
    expect(decideAutoSeparate({ training: false, roles: ["mix"], supportOk: true, cached: false })).toEqual({
      run: false,
      reason: "on-demand",
    });
    expect(
      decideAutoSeparate({
        training: false,
        roles: ["mix"],
        supportOk: true,
        cached: false,
        hasCheckpoint: true,
      }),
    ).toEqual({
      run: false,
      reason: "on-demand",
    });
    expect(decideAutoSeparate({ training: true, roles: ["mix"], supportOk: true, cached: false })).toEqual({
      run: false,
      reason: "training",
    });
    expect(decideAutoSeparate({ training: false, roles: ["mix", "drums"], supportOk: true, cached: false }).run).toBe(false);
    expect(decideAutoSeparate({ training: false, roles: ["drums", "bass", "other"], supportOk: true, cached: false }).reason).toBe("not-full-mix");
    expect(decideAutoSeparate({ training: false, roles: [], supportOk: true, cached: false }).run).toBe(false);
  });

  it("auto-restores stems only when already cached in IndexedDB, even without live Demucs support", () => {
    expect(decideAutoSeparate({ training: false, roles: ["mix"], supportOk: true, cached: true })).toEqual({
      run: true,
      reason: "cache",
    });
    expect(decideAutoSeparate({ training: false, roles: ["mix"], supportOk: false, cached: true })).toEqual({
      run: true,
      reason: "cache",
    });
    expect(decideAutoSeparate({ training: false, roles: ["mix"], supportOk: false, cached: false })).toEqual({
      run: false,
      reason: "unsupported",
    });
    expect(reuseCachedStems(null, true)).toBe(false);
    expect(reuseCachedStems({ bass: undefined }, true)).toBe(false);
    expect(reuseCachedStems({ bass: undefined }, false)).toBe(true);
    expect(reuseCachedStems({ bass: { left: new Float32Array(1) } }, true)).toBe(true);
  });
});
