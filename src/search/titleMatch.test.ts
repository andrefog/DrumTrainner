import { describe, expect, it } from "vitest";
import { matchRank, rankTitles } from "./titleMatch";

const TITLES = [
  { title: "Samba de Uma Nota Só" },
  { title: "Kisses To You" },
  { title: "Together" },
  { title: "Stone Temple" },
  { title: "Essa Tal Felicidade" },
  { title: "Toxicity" },
  { title: "Me And You Together" },
];

describe("title matching", () => {
  it("keeps a single letter to titles that start with it", () => {
    const titles = rankTitles("S", TITLES).map((item) => item.title);
    expect(titles).toEqual(["Samba de Uma Nota Só", "Stone Temple"]);
    expect(matchRank("S", "Kisses To You")).toBeNull();
    expect(matchRank("SA", "Samba de Uma Nota Só")).toBe(0);
  });

  it("matches a whole inner word and never a word prefix", () => {
    expect(matchRank("TO", "Toxicity")).toBe(0);
    expect(matchRank("TO", "Together")).toBe(0);
    expect(matchRank("TO", "Kisses To You")).toBe(1);
    expect(matchRank("TO", "Me And You Together")).toBeNull();
    expect(matchRank("TO", "Stone Temple")).toBeNull();
    expect(matchRank("TO", "Essa Tal Felicidade")).toBeNull();
  });

  it("ranks a title prefix before an inner word and ignores accents", () => {
    const ranked = rankTitles("to", TITLES).map((item) => item.title);
    expect(ranked.indexOf("Together")).toBeLessThan(ranked.indexOf("Kisses To You"));
    expect(ranked.indexOf("Toxicity")).toBeLessThan(ranked.indexOf("Kisses To You"));
    expect(ranked).not.toContain("Me And You Together");
    expect(ranked).not.toContain("Stone Temple");
    expect(matchRank("sao", "São Paulo")).toBe(0);
    expect(matchRank("nova", "Canção Nova")).toBe(1);
  });
});
