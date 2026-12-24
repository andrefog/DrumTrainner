import { ENCHOR_API, ENCHOR_API_PREFIX, ENCHOR_FILES, ENCHOR_FILES_PREFIX } from "./links";

/** Which same-origin prefix this proxy is allowed to serve. */
export type EnchorProxyKind = "api" | "files";

const ORIGIN: Record<EnchorProxyKind, string> = {
  api: ENCHOR_API,
  files: ENCHOR_FILES,
};

const PREFIX: Record<EnchorProxyKind, string> = {
  api: ENCHOR_API_PREFIX,
  files: ENCHOR_FILES_PREFIX,
};

const DROP_REQUEST = new Set([
  "cookie",
  "host",
  "origin",
  "referer",
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "content-length",
  "accept-encoding",
]);

const KEEP_RESPONSE = new Set([
  "content-type",
  "content-length",
  "content-range",
  "accept-ranges",
  "content-disposition",
]);

type FetchInit = RequestInit & { duplex?: "half" };

/**
 * Map a same-origin proxy URL onto exactly one allowed upstream.
 * The incoming host is ignored. A path that escapes the prefix, or a
 * protocol-relative rest (`//evil`), is refused.
 */
export function rewriteEnchorUrl(requestUrl: string, kind: EnchorProxyKind): string | null {
  let incoming: URL;
  try {
    incoming = new URL(requestUrl);
  } catch {
    return null;
  }
  const prefix = PREFIX[kind];
  const path = incoming.pathname;
  if (path !== prefix && !path.startsWith(`${prefix}/`)) return null;

  let rest = path.slice(prefix.length);
  if (rest === "") rest = "/";
  if (!rest.startsWith("/") || rest.startsWith("//") || rest.includes("\\")) return null;

  const base = new URL(ORIGIN[kind]);
  const target = new URL(rest, base);
  if (target.origin !== base.origin) return null;
  target.search = incoming.search;
  target.hash = "";
  return target.toString();
}

/** Turn an upstream redirect into a same-origin proxy path, or null if the host is not allowed. */
export function rewriteEnchorRedirect(location: string, upstreamUrl: string): string | null {
  let target: URL;
  try {
    target = new URL(location, upstreamUrl);
  } catch {
    return null;
  }
  const kind = kindForOrigin(target.origin);
  if (!kind) return null;
  return `${PREFIX[kind]}${target.pathname}${target.search}`;
}

/** Headers sent upstream. Cookies and hop-by-hop fields stay on our origin. */
export function forwardRequestHeaders(incoming: Headers): Headers {
  const out = new Headers();
  incoming.forEach((value, key) => {
    if (DROP_REQUEST.has(key.toLowerCase())) return;
    out.append(key, value);
  });
  return out;
}

/**
 * Response headers the browser is allowed to see.
 * CORP is always ours (`same-origin`), never the upstream value.
 * Search responses are not cached. Successful file downloads are.
 */
export function buildProxyHeaders(upstream: Headers, kind: EnchorProxyKind, status: number): Headers {
  const out = new Headers();
  upstream.forEach((value, key) => {
    if (!KEEP_RESPONSE.has(key.toLowerCase())) return;
    out.append(key, value);
  });
  out.set("cross-origin-resource-policy", "same-origin");
  out.set("cache-control", cacheControl(kind, status));
  return out;
}

export function cacheControl(kind: EnchorProxyKind, status: number): string {
  if (kind === "files" && status === 200) return "public, max-age=86400";
  return "no-store";
}

export async function proxyEnchor(
  request: Request,
  kind: EnchorProxyKind,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  const target = rewriteEnchorUrl(request.url, kind);
  if (!target) return textResponse("Caminho recusado.", 400, kind);

  const method = request.method.toUpperCase();
  const sendBody = method !== "GET" && method !== "HEAD" && request.body != null;
  const init: FetchInit = {
    method,
    headers: forwardRequestHeaders(request.headers),
    redirect: "manual",
  };
  if (sendBody) {
    init.body = request.body;
    init.duplex = "half";
  }

  let upstream: Response;
  try {
    upstream = await fetchImpl(target, init);
  } catch {
    return textResponse("Não foi possível falar com o Enchor.", 502, kind);
  }

  if (upstream.status >= 300 && upstream.status < 400) {
    const location = rewriteEnchorRedirect(upstream.headers.get("location") ?? "", target);
    if (!location) return textResponse("Redirecionamento recusado.", 502, kind);
    const headers = buildProxyHeaders(upstream.headers, kind, upstream.status);
    headers.set("location", location);
    return new Response(null, { status: upstream.status, statusText: upstream.statusText, headers });
  }

  const headers = buildProxyHeaders(upstream.headers, kind, upstream.status);
  if (kind === "files" && target.toLowerCase().endsWith(".jpg")) {
    const type = headers.get("content-type")?.toLowerCase() ?? "";
    if (!type || type.startsWith("application/octet-stream")) {
      headers.set("content-type", "image/jpeg");
    }
  }
  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers,
  });
}

function kindForOrigin(origin: string): EnchorProxyKind | null {
  if (origin === new URL(ENCHOR_API).origin) return "api";
  if (origin === new URL(ENCHOR_FILES).origin) return "files";
  return null;
}

function textResponse(message: string, status: number, kind: EnchorProxyKind): Response {
  const headers = buildProxyHeaders(new Headers({ "content-type": "text/plain; charset=utf-8" }), kind, status);
  return new Response(message, { status, headers });
}
