import { describe, expect, it } from "vitest";
import { downloadChart, probeSeparateStems, searchDrumCharts } from "./client";
import { enchorSearchBody, sngDownloadUrl } from "./links";
import { formatDuration, mapEnchorSearch, sngFileName } from "./map";

const HIT = {
  name: "Discordant Nation",
  artist: "Killswitch Engage",
  charter: "sylvexite",
  song_length: 162557,
  md5: "f8a4f5fbef83f0ea9e50cb063c8bbb2e",
  encoderVersion: 2,
  hasVideoBackground: true,
  notesData: {
    has2xKick: true,
    noteCounts: [
      { instrument: "drums", difficulty: "expert", count: 1927 },
      { instrument: "drums", difficulty: "hard", count: 800 },
      { instrument: "guitar", difficulty: "expert", count: 10 },
    ],
  },
};

describe("Enchor search mapping", () => {
  it("asks for drum charts and describes one page of results", () => {
    expect(enchorSearchBody("  birds  ", 2)).toEqual({
      search: "birds",
      per_page: 20,
      page: 2,
      instrument: "drums",
      difficulty: null,
      drumType: null,
      drumsReviewed: false,
      sort: null,
      source: "website",
    });
    const page = mapEnchorSearch({ found: 7, page: 1, data: [HIT, { name: "sem md5" }] });
    expect(page.total).toBe(7);
    expect(page.hits).toHaveLength(1);
    const hit = page.hits[0]!;
    expect(hit.title).toBe("Discordant Nation");
    expect(hit.artist).toBe("Killswitch Engage");
    expect(hit.charter).toBe("sylvexite");
    expect(hit.durationLabel).toBe(formatDuration(162557));
    expect(hit.durationLabel).toBe("2:43");
    expect(hit.difficulties.map((item) => item.label)).toEqual(["Difícil", "Expert", "Expert+"]);
    expect(hit.downloadUrl).toBe(sngDownloadUrl(hit.md5, 2, true));
    expect(hit.downloadUrl).toBe("https://files.enchor.us/charts/v2/f8a4f5fbef83f0ea9e50cb063c8bbb2e_novideo.sng");
    expect(hit.videoUrl).toContain("/charts/v2/f8a4f5fbef83f0ea9e50cb063c8bbb2e.sng");
    expect(hit.pageUrl).toBe("https://www.enchor.us/chart/f8a4f5fbef83f0ea9e50cb063c8bbb2e");
    expect(sngFileName(hit)).toBe("Killswitch Engage - Discordant Nation.sng");
    expect(sngDownloadUrl("abc", 0, false)).toBe("https://files.enchor.us/abc.sng");
  });

  it("sends every field the Enchor website uses", () => {
    const body = enchorSearchBody("limp bizkit", 1);
    expect(body).toEqual({
      search: "limp bizkit",
      per_page: 20,
      page: 1,
      instrument: "drums",
      difficulty: null,
      drumType: null,
      drumsReviewed: false,
      sort: null,
      source: "website",
    });
    expect(Object.keys(body)).toEqual([
      "search",
      "per_page",
      "page",
      "instrument",
      "difficulty",
      "drumType",
      "drumsReviewed",
      "sort",
      "source",
    ]);
  });

  it("keeps found and pagination, and hides a chart with no drum part", () => {
    const page = mapEnchorSearch({
      found: 15,
      page: 1,
      data: [HIT, { ...HIT, md5: "b".repeat(32), name: "Sem bateria", diff_drums: -1 }, { name: "sem md5" }],
    });
    expect(page.total).toBe(15);
    expect(page.page).toBe(1);
    expect(page.received).toBe(3);
    expect(page.hits.map((hit) => hit.title)).toEqual(["Discordant Nation"]);
    expect(page.hasMore).toBe(false);
    const full = mapEnchorSearch({
      found: 323,
      page: 1,
      data: Array.from({ length: 20 }, (_, index) => ({ ...HIT, md5: index.toString(16).padStart(32, "a"), name: `Faixa ${index}` })),
    });
    expect(full.total).toBe(323);
    expect(full.received).toBe(20);
    expect(full.hits).toHaveLength(20);
    expect(full.hasMore).toBe(true);
  });

  it("refuses a payload that is not a search page", () => {
    expect(() => mapEnchorSearch({ ok: true })).toThrow(/inesperado/);
  });
});

describe("Enchor client", () => {
  it("calls the public search first and uses the dev proxy only when that fails", async () => {
    const calls: { url: string; body: string }[] = [];
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input);
      calls.push({ url, body: String(init?.body ?? "") });
      if (url.startsWith("https://api.enchor.us")) throw new TypeError("Failed to fetch");
      return json({ found: 1, page: 1, data: [HIT] });
    };
    const page = await searchDrumCharts("nation", 1, fetchImpl);
    expect(page.hits[0]?.title).toBe("Discordant Nation");
    expect(calls.map((call) => call.url)).toEqual(["https://api.enchor.us/search", "/enchor-api/search"]);
    expect(JSON.parse(calls[0]?.body ?? "").instrument).toBe("drums");
  });

  it("does not touch the proxy when the public host answers", async () => {
    let calls = 0;
    const fetchImpl: typeof fetch = async () => {
      calls += 1;
      return json({ found: 0, page: 1, data: [] });
    };
    const page = await searchDrumCharts("nada", 1, fetchImpl);
    expect(page.hits).toEqual([]);
    expect(calls).toBe(1);
  });

  it("downloads from the public file host and reports progress", async () => {
    const payload = Uint8Array.from([9, 8, 7, 6]);
    let calls = 0;
    const fetchImpl: typeof fetch = async (input) => {
      calls += 1;
      expect(String(input)).toBe("https://files.enchor.us/charts/v2/f8a4f5fbef83f0ea9e50cb063c8bbb2e_novideo.sng");
      return bytesResponse(payload, 200, { "content-length": "4" });
    };
    const steps: number[] = [];
    const data = await downloadChart(
      {
        md5: HIT.md5,
        encoderVersion: 2,
        hasVideo: true,
        downloadUrl: "https://files.enchor.us/charts/v2/f8a4f5fbef83f0ea9e50cb063c8bbb2e_novideo.sng",
      },
      (progress) => steps.push(progress.loaded),
      fetchImpl,
    );
    expect(data).toEqual(payload);
    expect(steps.at(-1)).toBe(4);
    expect(calls).toBe(1);
  });

  it("classifies stems from a package header without needing the whole song", async () => {
    const packed = tinySng([
      { name: "notes.chart", data: Uint8Array.from([1, 2, 3]) },
      { name: "drums.ogg", data: Uint8Array.from([4]) },
      { name: "guitar.ogg", data: Uint8Array.from([5]) },
    ]);
    const fetchImpl: typeof fetch = async (input, init) => {
      expect(String(input)).toContain("https://files.enchor.us/");
      const headers = init?.headers as { Range?: string } | undefined;
      expect(headers?.Range ?? "").toMatch(/^bytes=0-/);
      return bytesResponse(packed, 206);
    };
    const flag = await probeSeparateStems({ md5: "a".repeat(32), encoderVersion: 0 }, fetchImpl);
    expect(flag).toBe(true);
  });
});

function bytesResponse(data: Uint8Array, status: number, headers?: Record<string, string>): Response {
  const copy = new ArrayBuffer(data.byteLength);
  new Uint8Array(copy).set(data);
  return new Response(copy, { status, headers });
}

function tinySng(files: { name: string; data: Uint8Array }[]): Uint8Array {
  const mask = Uint8Array.from({ length: 16 }, () => 3);
  const metaBody = u64(0);
  const indexBodyLen = 8 + files.reduce((sum, file) => sum + 1 + file.name.length + 16, 0);
  let cursor = 50 + metaBody.length + indexBodyLen;
  const metas: Uint8Array[] = [];
  const payloads: Uint8Array[] = [];
  for (const file of files) {
    const name = new TextEncoder().encode(file.name);
    metas.push(concat([Uint8Array.from([name.length]), name, u64(file.data.length), u64(cursor)]));
    const masked = new Uint8Array(file.data.length);
    for (let i = 0; i < file.data.length; i++) masked[i] = file.data[i]! ^ mask[i & 15]! ^ (i & 0xff);
    payloads.push(masked);
    cursor += file.data.length;
  }
  const indexBody = concat([u64(files.length), ...metas]);
  const fileBytes = concat(payloads);
  return concat([
    new TextEncoder().encode("SNGPKG"),
    u32(1),
    mask,
    u64(metaBody.length),
    metaBody,
    u64(indexBody.length),
    indexBody,
    u64(fileBytes.length),
    fileBytes,
  ]);
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.byteLength, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.byteLength;
  }
  return out;
}

function u32(value: number): Uint8Array {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value, true);
  return bytes;
}

function u64(value: number): Uint8Array {
  const bytes = new Uint8Array(8);
  new DataView(bytes.buffer).setBigUint64(0, BigInt(value), true);
  return bytes;
}

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
}
