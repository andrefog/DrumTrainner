import { describe, expect, it } from "vitest";
import { onRequest as onApi } from "../../functions/enchor-api/[[path]]";
import { onRequest as onFiles } from "../../functions/enchor-files/[[path]]";
import { ENCHOR_API_PREFIX, ENCHOR_FILES_PREFIX } from "./links";
import {
  buildProxyHeaders,
  cacheControl,
  forwardRequestHeaders,
  proxyEnchor,
  rewriteEnchorRedirect,
  rewriteEnchorUrl,
} from "./proxy";

describe("Enchor proxy path rewrite", () => {
  it("sends search and chart paths to the two allowed hosts only", () => {
    expect(rewriteEnchorUrl("https://drumtrainner.pages.dev/enchor-api/search?page=1", "api")).toBe(
      "https://api.enchor.us/search?page=1",
    );
    expect(
      rewriteEnchorUrl("http://localhost:5173/enchor-files/charts/v2/abc_novideo.sng", "files"),
    ).toBe("https://files.enchor.us/charts/v2/abc_novideo.sng");
    expect(ENCHOR_API_PREFIX).toBe("/enchor-api");
    expect(ENCHOR_FILES_PREFIX).toBe("/enchor-files");
  });

  it("refuses another prefix, a protocol-relative path, and a bad URL", () => {
    expect(rewriteEnchorUrl("https://drumtrainner.pages.dev/enchor-files/charts/a.sng", "api")).toBeNull();
    expect(rewriteEnchorUrl("https://drumtrainner.pages.dev/enchor-api//evil.example/steal", "api")).toBeNull();
    expect(rewriteEnchorUrl("https://drumtrainner.pages.dev/enchor-api/../../etc/passwd", "api")).toBeNull();
    expect(rewriteEnchorUrl("not a url", "api")).toBeNull();
  });

  it("rewrites redirects only when they stay on api.enchor.us or files.enchor.us", () => {
    expect(rewriteEnchorRedirect("https://files.enchor.us/charts/v2/a.sng", "https://files.enchor.us/old")).toBe(
      "/enchor-files/charts/v2/a.sng",
    );
    expect(rewriteEnchorRedirect("/search?page=2", "https://api.enchor.us/search")).toBe("/enchor-api/search?page=2");
    expect(rewriteEnchorRedirect("https://evil.example/x", "https://api.enchor.us/search")).toBeNull();
    expect(rewriteEnchorRedirect("https://files.enchor.us/a.sng", "https://api.enchor.us/search")).toBe(
      "/enchor-files/a.sng",
    );
  });
});

describe("Enchor proxy headers", () => {
  it("drops cookies on the way out and keeps the content type and range", () => {
    const headers = forwardRequestHeaders(
      new Headers({
        cookie: "session=secret",
        host: "drumtrainner.pages.dev",
        origin: "https://drumtrainner.pages.dev",
        "content-type": "application/json",
        "accept-encoding": "gzip",
        range: "bytes=0-8191",
      }),
    );
    expect(headers.get("cookie")).toBeNull();
    expect(headers.get("host")).toBeNull();
    expect(headers.get("origin")).toBeNull();
    expect(headers.get("accept-encoding")).toBeNull();
    expect(headers.get("content-type")).toBe("application/json");
    expect(headers.get("range")).toBe("bytes=0-8191");
  });

  it("forces same-origin CORP, drops set-cookie, and caches only finished file downloads", () => {
    const headers = buildProxyHeaders(
      new Headers({
        "content-type": "application/octet-stream",
        "content-length": "42",
        "set-cookie": "sid=nope",
        "cross-origin-resource-policy": "cross-origin",
        "cache-control": "no-cache",
      }),
      "files",
      200,
    );
    expect(headers.get("content-type")).toBe("application/octet-stream");
    expect(headers.get("content-length")).toBe("42");
    expect(headers.get("set-cookie")).toBeNull();
    expect(headers.get("cross-origin-resource-policy")).toBe("same-origin");
    expect(headers.get("cache-control")).toBe("public, max-age=86400");
    expect(cacheControl("api", 200)).toBe("no-store");
    expect(cacheControl("files", 206)).toBe("no-store");
  });
});

describe("Enchor proxy request", () => {
  it("forwards a search POST and streams the JSON back without upstream CORP", async () => {
    const seen: { url: string; method: string; body: string; cookie: string | null }[] = [];
    const fetchImpl: typeof fetch = async (input, init) => {
      seen.push({
        url: String(input),
        method: init?.method ?? "GET",
        body: await new Response(init?.body).text(),
        cookie: new Headers(init?.headers).get("cookie"),
      });
      return new Response(JSON.stringify({ found: 1 }), {
        status: 200,
        headers: {
          "content-type": "application/json",
          "set-cookie": "sid=nope",
          "cross-origin-resource-policy": "same-origin",
        },
      });
    };
    const response = await proxyEnchor(
      new Request("https://drumtrainner.pages.dev/enchor-api/search", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: "session=secret" },
        body: JSON.stringify({ instrument: "drums" }),
      }),
      "api",
      fetchImpl,
    );
    expect(seen).toEqual([
      {
        url: "https://api.enchor.us/search",
        method: "POST",
        body: JSON.stringify({ instrument: "drums" }),
        cookie: null,
      },
    ]);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/json");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(response.headers.get("cross-origin-resource-policy")).toBe("same-origin");
    expect(await response.json()).toEqual({ found: 1 });
  });

  it("wires the Pages handlers to the same two prefixes", async () => {
    const urls: string[] = [];
    const original = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      urls.push(String(input));
      return new Response("ok", { status: 200, headers: { "content-type": "text/plain" } });
    }) as typeof fetch;
    try {
      const search = await onApi({
        request: new Request("https://drumtrainner.pages.dev/enchor-api/search", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: "{}",
        }),
      });
      const file = await onFiles({
        request: new Request("https://drumtrainner.pages.dev/enchor-files/charts/v2/abc.sng"),
      });
      expect(search.status).toBe(200);
      expect(file.headers.get("cache-control")).toBe("public, max-age=86400");
      expect(urls).toEqual([
        "https://api.enchor.us/search",
        "https://files.enchor.us/charts/v2/abc.sng",
      ]);
    } finally {
      globalThis.fetch = original;
    }
  });

  it("does not follow a redirect to a host outside the allowlist", async () => {
    let calls = 0;
    const fetchImpl: typeof fetch = async () => {
      calls += 1;
      return new Response(null, { status: 302, headers: { location: "https://evil.example/steal" } });
    };
    const response = await proxyEnchor(
      new Request("https://drumtrainner.pages.dev/enchor-files/charts/a.sng"),
      "files",
      fetchImpl,
    );
    expect(calls).toBe(1);
    expect(response.status).toBe(502);
    expect(response.headers.get("location")).toBeNull();
  });
});
