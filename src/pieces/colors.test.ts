import { describe, expect, it } from "vitest";
import type { KitProfileId } from "../input/kitProfile";
import { PIECE_ORDER } from "./mapping";
import {
  COLOR_STORAGE_KEY,
  DEFAULT_COLORS,
  duplicateColors,
  normalizeHex,
  readOverrides,
  resetColors,
  resolveColors,
  writeColor,
  type ColorStorage,
} from "./colors";

function memory(): ColorStorage & { dump: Map<string, string> } {
  const dump = new Map<string, string>();
  return {
    dump,
    getItem: (key) => dump.get(key) ?? null,
    setItem: (key, value) => {
      dump.set(key, value);
    },
  };
}

describe("default piece colors", () => {
  it("gives every piece a distinct sticker", () => {
    const values = PIECE_ORDER.map((id) => DEFAULT_COLORS[id]);
    expect(new Set(values).size).toBe(PIECE_ORDER.length);
    expect(duplicateColors(DEFAULT_COLORS, PIECE_ORDER)).toEqual([]);
  });
});

describe("color store", () => {
  const profile: KitProfileId = "alesis-nitro-pro-xl";

  it("starts from the defaults", () => {
    const storage = memory();
    expect(readOverrides(storage, profile)).toEqual({});
    expect(resolveColors(null).snare).toBe(DEFAULT_COLORS.snare);
  });

  it("saves an override for one kit and leaves the other kit alone", () => {
    const storage = memory();
    writeColor(storage, profile, "snare", "#112233");
    expect(resolveColors(readOverrides(storage, profile)).snare).toBe("#112233");
    expect(resolveColors(readOverrides(storage, "alesis-nitro-pro")).snare).toBe(DEFAULT_COLORS.snare);
    expect(storage.dump.get(COLOR_STORAGE_KEY)).toContain("alesis-nitro-pro-xl");
  });

  it("accepts a short hex and ignores junk", () => {
    expect(normalizeHex("#ABC")).toBe("#aabbcc");
    expect(normalizeHex("red")).toBeNull();
    const storage = memory();
    writeColor(storage, profile, "kick", "nope");
    expect(readOverrides(storage, profile).kick).toBeUndefined();
    expect(resolveColors({ kick: "nope" }).kick).toBe(DEFAULT_COLORS.kick);
  });

  it("drops an override that matches the default", () => {
    const storage = memory();
    writeColor(storage, profile, "crash", "#010101");
    writeColor(storage, profile, "crash", DEFAULT_COLORS.crash);
    expect(readOverrides(storage, profile).crash).toBeUndefined();
  });

  it("resets one kit back to the defaults", () => {
    const storage = memory();
    writeColor(storage, profile, "ride", "#010101");
    writeColor(storage, "generic", "kick", "#020202");
    expect(resetColors(storage, profile)).toEqual({});
    expect(resolveColors(readOverrides(storage, profile)).ride).toBe(DEFAULT_COLORS.ride);
    expect(resolveColors(readOverrides(storage, "generic")).kick).toBe("#020202");
  });

  it("warns only when two active pieces share a color", () => {
    const colors = resolveColors({ snare: DEFAULT_COLORS.kick });
    expect(duplicateColors(colors, ["kick", "snare", "ride"])).toEqual([["kick", "snare"]]);
    expect(duplicateColors(colors, ["snare"])).toEqual([]);
    expect(duplicateColors(colors, ["ride", "crash"])).toEqual([]);
  });
});
