import { describe, expect, it } from "vitest";
import { normalizeSearch, rankBySearch, rankMatch } from "./rank";

const SONGS = [
  { title: "Hot Dog", artist: "Kadinja" },
  { title: "My Way", artist: "Limp Bizkit" },
  { title: "Break Stuff", artist: "Limp Bizkit" },
  { title: "Standing Still", artist: "The Break Down" },
  { title: "Re-Arranged", artist: "Limp Bizkit" },
  { title: "Limping Like a Dog", artist: "The Callous Daoboys" },
];

describe("search ranking", () => {
  it("ignores case, accents, and punctuation", () => {
    expect(normalizeSearch("  Limp, Bizkit! ")).toBe("limp bizkit");
    expect(normalizeSearch("São José")).toBe("sao jose");
    expect(rankMatch("SAO", { title: "São Paulo", artist: "" })?.tier).toBe(1);
  });

  it("ranks a title or artist prefix ahead of a phrase that only appears inside", () => {
    expect(rankMatch("limp bizkit", { title: "My Way", artist: "Limp Bizkit" })?.tier).toBe(1);
    expect(rankMatch("break", { title: "Break Stuff", artist: "Limp Bizkit" })?.tier).toBe(1);
    expect(rankMatch("bizkit", { title: "My Way", artist: "Limp Bizkit" })?.tier).toBe(2);
    expect(rankMatch("break", { title: "Standing Still", artist: "The Break Down" })?.tier).toBe(2);
  });

  it("treats every word in any order as better than a partial word set", () => {
    expect(rankMatch("bizkit limp", { title: "My Way", artist: "Limp Bizkit" })?.tier).toBe(3);
    expect(rankMatch("break stuff bizkit", { title: "Break Stuff", artist: "Limp Bizkit" })).toEqual({
      tier: 3,
      words: 3,
    });
    expect(rankMatch("break stuff zebra", { title: "Break Stuff", artist: "Limp Bizkit" })).toEqual({
      tier: 4,
      words: 2,
    });
    expect(rankMatch("zebra", { title: "Break Stuff", artist: "Limp Bizkit" })).toBeNull();
  });

  it("orders the four tiers and keeps more matched words ahead inside the last tier", () => {
    const ranked = rankBySearch("break stuff", SONGS, (song) => song).map((song) => song.title);
    expect(ranked[0]).toBe("Break Stuff");
    expect(ranked).toContain("Standing Still");
    expect(ranked.indexOf("Break Stuff")).toBeLessThan(ranked.indexOf("Standing Still"));
    expect(ranked).not.toContain("Hot Dog");
    const partial = rankBySearch("break limp zebra", SONGS, (song) => song);
    const two = partial.find((song) => song.title === "Break Stuff");
    const one = partial.find((song) => song.title === "Standing Still");
    expect(partial.indexOf(two!)).toBeLessThan(partial.indexOf(one!));
  });
});
