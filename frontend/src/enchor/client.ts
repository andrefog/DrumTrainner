import { isDrumStemSet, pickAudioFiles } from "../import/audioFiles";
import {
  ENCHOR_API,
  ENCHOR_API_PREFIX,
  ENCHOR_FILES,
  ENCHOR_FILES_PREFIX,
  enchorSearchBody,
  proxyFileUrl,
  sngDownloadUrl,
  sngPath,
} from "./links";
import { mapEnchorSearch, type DrumChartHit, type EnchorPage } from "./map";
import { parseSng, SngParseError } from "../sng/parseSng";

export class EnchorError extends Error {
  readonly kind: "rate" | "blocked" | "rejected" | "missing";
  readonly directUrl: string | null;

  constructor(message: string, kind: "rate" | "blocked" | "rejected" | "missing", directUrl: string | null = null) {
    super(message);
    this.name = "EnchorError";
    this.kind = kind;
    this.directUrl = directUrl;
  }
}

const RATE_MESSAGE = "O Enchor pediu uma pausa. Espere um pouco e busque de novo.";
const BLOCKED_SEARCH = "Não foi possível falar com o Enchor. O servidor pode ter bloqueado o acesso direto do navegador.";
const BLOCKED_DOWNLOAD =
  "O Enchor bloqueou o download direto neste navegador. Baixe o .sng pelo link e solte o arquivo na aba Arquivos.";

type FetchLike = typeof fetch;

/**
 * Direct call first. api.enchor.us sends `Cross-Origin-Resource-Policy: same-origin`,
 * which a COEP page cannot read — and the browser still prints that failure.
 * When the document is cross-origin isolated, skip that call and use the same-origin
 * proxy (`/enchor-api`). Vite serves it in dev; Pages Functions serve it in production.
 */
export function isAbortError(err: unknown): boolean {
  return err instanceof Error && err.name === "AbortError";
}

export async function fetchEnchorJson(
  path: string,
  body: unknown,
  fetchImpl: FetchLike = fetch,
  signal?: AbortSignal,
): Promise<unknown> {
  const init: RequestInit = {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  };
  if (!pageIsIsolated()) {
    const direct = await readJson(() => fetchImpl(`${ENCHOR_API}${path}`, init));
    if (direct.kind === "ok") return direct.json;
    if (direct.kind === "rate") throw new EnchorError(RATE_MESSAGE, "rate");
    if (direct.kind === "rejected") throw new EnchorError("A busca no Enchor foi recusada. Tente outros termos.", "rejected");
  }

  const proxied = await readJson(() => fetchImpl(`${ENCHOR_API_PREFIX}${path}`, init));
  if (proxied.kind === "ok") return proxied.json;
  if (proxied.kind === "rate") throw new EnchorError(RATE_MESSAGE, "rate");
  throw new EnchorError(BLOCKED_SEARCH, "blocked");
}

export async function searchDrumCharts(
  query: string,
  page: number,
  fetchImpl: FetchLike = fetch,
  signal?: AbortSignal,
): Promise<EnchorPage> {
  const json = await fetchEnchorJson("/search", enchorSearchBody(query, page), fetchImpl, signal);
  try {
    return mapEnchorSearch(json);
  } catch (err) {
    throw new EnchorError(err instanceof Error ? err.message : "Resposta de busca do Enchor em formato inesperado.", "rejected");
  }
}

export type DownloadProgress = { loaded: number; total: number | null };

/**
 * Download a chart package. Tries the public file host first, then `/enchor-files`
 * (Vite in dev, Pages Functions in production).
 * A chart with video is requested without the video track, then with it if that file is missing.
 */
export async function downloadChart(
  hit: Pick<DrumChartHit, "md5" | "encoderVersion" | "hasVideo" | "downloadUrl">,
  onProgress: (progress: DownloadProgress) => void,
  fetchImpl: FetchLike = fetch,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  const attempts = downloadAttempts(hit);
  let sawNetwork = false;
  for (const attempt of attempts) {
    try {
      const res = await fetchImpl(attempt.url, { signal });
      if (res.status === 404) continue;
      if (res.status === 429) throw new EnchorError(RATE_MESSAGE, "rate", hit.downloadUrl);
      if (!res.ok || !res.body) continue;
      return await readBody(res, onProgress, signal);
    } catch (err) {
      if (err instanceof EnchorError) throw err;
      if (signal?.aborted) throw err;
      sawNetwork = true;
    }
  }
  if (sawNetwork) throw new EnchorError(BLOCKED_DOWNLOAD, "blocked", hit.downloadUrl);
  throw new EnchorError("O Enchor não encontrou esse .sng.", "missing", hit.downloadUrl);
}

/** Read just enough of a package to see whether it carries separate audio stems. */
export async function probeSeparateStems(
  hit: Pick<DrumChartHit, "md5" | "encoderVersion">,
  fetchImpl: FetchLike = fetch,
): Promise<boolean | null> {
  const urls = [sngDownloadUrl(hit.md5, hit.encoderVersion, false), proxyFileUrl(hit.md5, hit.encoderVersion, false)];
  for (const url of urls) {
    const flag = await probeUrl(url, fetchImpl);
    if (flag !== null) return flag;
  }
  return null;
}

function downloadAttempts(hit: Pick<DrumChartHit, "md5" | "encoderVersion" | "hasVideo">): { url: string }[] {
  const paths = [sngPath(hit.md5, hit.encoderVersion, hit.hasVideo)];
  if (hit.hasVideo) paths.push(sngPath(hit.md5, hit.encoderVersion, false));
  const attempts: { url: string }[] = [];
  for (const path of paths) {
    attempts.push({ url: `${ENCHOR_FILES}/${path}` });
  }
  for (const path of paths) attempts.push({ url: `${ENCHOR_FILES_PREFIX}/${path}` });
  return attempts;
}

async function probeUrl(url: string, fetchImpl: FetchLike): Promise<boolean | null> {
  let end = 8192;
  for (let attempt = 0; attempt < 3; attempt++) {
    let bytes: Uint8Array;
    try {
      bytes = await fetchPrefix(url, end, fetchImpl);
    } catch {
      return null;
    }
    if (!bytes.length) return null;
    try {
      const pkg = parseSng(bytes);
      const roles = pickAudioFiles(pkg.entries.map((entry) => ({ name: entry.name }))).map((item) => item.role);
      return isDrumStemSet(roles);
    } catch (err) {
      if (err instanceof SngParseError && err.code === "truncated" && err.needed && err.needed > bytes.length && err.needed <= 262144) {
        end = err.needed;
        continue;
      }
      if (err instanceof SngParseError && err.code === "invalid") return null;
      return null;
    }
  }
  return null;
}

async function fetchPrefix(url: string, end: number, fetchImpl: FetchLike): Promise<Uint8Array> {
  const res = await fetchImpl(url, { headers: { Range: `bytes=0-${end - 1}` } });
  if (!res.ok && res.status !== 206) return new Uint8Array(0);
  if (!res.body) return new Uint8Array(await res.arrayBuffer());
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let got = 0;
  while (got < end) {
    const step = await reader.read();
    if (step.done) break;
    chunks.push(step.value);
    got += step.value.byteLength;
  }
  await reader.cancel().catch(() => undefined);
  return concat(chunks, Math.min(got, end));
}

async function readBody(res: Response, onProgress: (progress: DownloadProgress) => void, signal?: AbortSignal): Promise<Uint8Array> {
  const totalHeader = Number(res.headers.get("content-length") ?? "");
  const total = Number.isFinite(totalHeader) && totalHeader > 0 ? totalHeader : null;
  if (!res.body) {
    const data = new Uint8Array(await res.arrayBuffer());
    onProgress({ loaded: data.byteLength, total: data.byteLength });
    return data;
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  onProgress({ loaded: 0, total });
  while (true) {
    if (signal?.aborted) {
      await reader.cancel().catch(() => undefined);
      throw new DOMException("Aborted", "AbortError");
    }
    const step = await reader.read();
    if (step.done) break;
    chunks.push(step.value);
    loaded += step.value.byteLength;
    onProgress({ loaded, total });
  }
  return concat(chunks, loaded);
}

function concat(chunks: Uint8Array[], length: number): Uint8Array {
  const out = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    const take = Math.min(chunk.byteLength, length - offset);
    if (take <= 0) break;
    out.set(take === chunk.byteLength ? chunk : chunk.subarray(0, take), offset);
    offset += take;
  }
  return out;
}

function pageIsIsolated(): boolean {
  return typeof crossOriginIsolated === "boolean" && crossOriginIsolated;
}

type ReadResult =
  | { kind: "ok"; json: unknown }
  | { kind: "rate" }
  | { kind: "rejected" }
  | { kind: "retry" };

async function readJson(load: () => Promise<Response>): Promise<ReadResult> {
  let res: Response;
  try {
    res = await load();
  } catch (err) {
    if (isAbortError(err)) throw err;
    return { kind: "retry" };
  }
  if (res.status === 429) return { kind: "rate" };
  if (res.status >= 400 && res.status < 500) return { kind: "rejected" };
  if (!res.ok) return { kind: "retry" };
  try {
    return { kind: "ok", json: await res.json() };
  } catch {
    return { kind: "retry" };
  }
}
