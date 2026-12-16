/** Chorus Encore hosts. Search is JSON; chart bytes live on the file host. */
export const ENCHOR_API = "https://api.enchor.us";
export const ENCHOR_FILES = "https://files.enchor.us";
export const ENCHOR_SITE = "https://www.enchor.us";

/**
 * Same-origin prefixes for both the Vite dev proxy and the Pages Functions.
 * The page sends COEP `require-corp`, and the public hosts answer with
 * `Cross-Origin-Resource-Policy: same-origin`, which the browser rejects.
 */
export const ENCHOR_API_PREFIX = "/enchor-api";
export const ENCHOR_FILES_PREFIX = "/enchor-files";

export const ENCHOR_PAGE_SIZE = 20;

/**
 * Body for `POST /search`. Same shape the Enchor website sends.
 * `source: "api"` makes the server fuzzy-match and ignore the drum filter.
 */
export type EnchorSearchBody = {
  search: string;
  per_page: number;
  page: number;
  instrument: "drums";
  difficulty: null;
  drumType: null;
  drumsReviewed: false;
  sort: null;
  source: "website";
};

export function enchorSearchBody(query: string, page: number): EnchorSearchBody {
  return {
    search: query.trim(),
    per_page: ENCHOR_PAGE_SIZE,
    page,
    instrument: "drums",
    difficulty: null,
    drumType: null,
    drumsReviewed: false,
    sort: null,
    source: "website",
  };
}

/** Another page exists when this response filled the page and `found` is larger. */
export function enchorHasMore(received: number, page: number, total: number): boolean {
  return received === ENCHOR_PAGE_SIZE && page * ENCHOR_PAGE_SIZE < total;
}

/**
 * Path under the file host. Encoder 0 lives at the root; later encoders use `charts/vN/`.
 * `_novideo` drops the background video when the chart has one.
 */
export function sngPath(md5: string, encoderVersion: number, skipVideo: boolean): string {
  const version = Number.isInteger(encoderVersion) && encoderVersion > 0 ? `charts/v${encoderVersion}/` : "";
  return `${version}${md5}${skipVideo ? "_novideo" : ""}.sng`;
}

export function sngDownloadUrl(md5: string, encoderVersion: number, skipVideo = false): string {
  return `${ENCHOR_FILES}/${sngPath(md5, encoderVersion, skipVideo)}`;
}

export function chartPageUrl(md5: string): string {
  return `${ENCHOR_SITE}/chart/${md5}`;
}

export function proxyFileUrl(md5: string, encoderVersion: number, skipVideo: boolean): string {
  return `${ENCHOR_FILES_PREFIX}/${sngPath(md5, encoderVersion, skipVideo)}`;
}
