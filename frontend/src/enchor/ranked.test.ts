import { describe, expect, it } from "vitest";
import { fallbackSearchWords, mergeRankedHits, searchRankedDrumCharts } from "./ranked";
import type { DrumChartHit } from "./map";

function hit(md5: string, title: string, artist: string): DrumChartHit {
  return {
    md5,
    title,
    artist,
    charter: "",
    durationMs: null,
    durationLabel: "—",
    difficulties: [],
    encoderVersion: 0,
    hasVideo: false,
    downloadUrl: "",
    videoUrl: null,
    pageUrl: "",
  };
}

describe("Enchor fallback merge", () => {
  it("only looks up extra words when the query has two or more, and at most three long ones", () => {
    expect(fallbackSearchWords("bizkit")).toEqual([]);
    expect(fallbackSearchWords("a to")).toEqual([]);
    expect(fallbackSearchWords("limp bizkit")).toEqual(["limp", "bizkit"]);
    expect(fallbackSearchWords("one two three four")).toEqual(["one", "two", "three"]);
  });

  it("keeps the exact chart first and drops a repeated md5", () => {
    const exact = [hit("a".repeat(32), "Limping Like a Dog", "The Callous Daoboys")];
    const extra = [
      hit("a".repeat(32), "Limping Like a Dog", "The Callous Daoboys"),
      hit("b".repeat(32), "My Way", "Limp Bizkit"),
      hit("c".repeat(32), "Hot Dog", "Kadinja"),
    ];
    const merged = mergeRankedHits("limp bizkit", exact, extra);
    expect(merged.map((item) => item.md5[0])).toEqual(["a", "b"]);
  });
});

describe("ranked Enchor search", () => {
  it("asks for each long word when the full query returns fewer than ten charts", async () => {
    const calls: string[] = [];
    const fetchImpl: typeof fetch = async (_input, init) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as { search: string };
      calls.push(body.search);
      const rows =
        body.search === "limp bizkit"
          ? [row("a".repeat(32), "Limping Like a Dog", "The Callous Daoboys")]
          : body.search === "limp"
            ? [row("a".repeat(32), "Limping Like a Dog", "The Callous Daoboys"), row("b".repeat(32), "My Way", "Limp Bizkit")]
            : [row("c".repeat(32), "Break Stuff", "Limp Bizkit")];
      return json({ found: rows.length, page: 1, data: rows });
    };
    const page = await searchRankedDrumCharts("limp bizkit", 1, fetchImpl);
    expect(calls).toEqual(["limp bizkit", "limp", "bizkit"]);
    expect(page.hits.map((item) => item.title)).toEqual(["Limping Like a Dog", "Break Stuff", "My Way"]);
    expect(page.total).toBe(3);
    expect(page.hasMore).toBe(false);
  });

  it("does not fan out when the full query already has ten drum charts", async () => {
    let calls = 0;
    const fetchImpl: typeof fetch = async () => {
      calls += 1;
      const data = Array.from({ length: 10 }, (_, index) => row(hex(index), `Song ${index}`, "Limp Bizkit"));
      return json({ found: 10, page: 1, data });
    };
    const page = await searchRankedDrumCharts("limp bizkit", 1, fetchImpl);
    expect(calls).toBe(1);
    expect(page.hits).toHaveLength(10);
    expect(page.total).toBe(10);
  });
});

function row(md5: string, name: string, artist: string) {
  return { md5, name, artist, encoderVersion: 0, diff_drums: 1 };
}

function hex(index: number): string {
  return index.toString(16).padStart(32, "0");
}

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
}
