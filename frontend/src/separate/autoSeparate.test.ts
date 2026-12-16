import { describe, expect, it } from "vitest";
import { decideAutoSeparate, isLoneFullMix } from "./autoSeparate";
import { reuseCachedStems } from "./cacheReuse";

describe("automatic separation", () => {
  it("starts only for one full-mix file, and never for a training", () => {
    expect(isLoneFullMix(["mix"])).toBe(true);
    expect(decideAutoSeparate({ training: false, roles: ["mix"], supportOk: true, cached: false })).toEqual({
      run: true,
      reason: "separate",
    });
    expect(decideAutoSeparate({ training: true, roles: ["mix"], supportOk: true, cached: false })).toEqual({
      run: false,
      reason: "training",
    });
    expect(decideAutoSeparate({ training: false, roles: ["mix", "drums"], supportOk: true, cached: false }).run).toBe(false);
    expect(decideAutoSeparate({ training: false, roles: ["drums", "bass", "other"], supportOk: true, cached: false }).reason).toBe("not-full-mix");
    expect(decideAutoSeparate({ training: false, roles: [], supportOk: true, cached: false }).run).toBe(false);
  });

  it("reuses a cached split and refuses a device that cannot run Demucs", () => {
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
