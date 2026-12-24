import { albumArtUrl, chartPageUrl, sngDownloadUrl } from "./links";

export type DrumDifficultyId = "easy" | "medium" | "hard" | "expert" | "expert+";

export type DrumChartHit = {
  md5: string;
  title: string;
  artist: string;
  charter: string;
  /** Milliseconds, or null when the chart has no length. */
  durationMs: number | null;
  durationLabel: string;
  difficulties: { id: DrumDifficultyId; label: string }[];
  encoderVersion: number;
  hasVideo: boolean;
  /** Public file URL, without the video track when the chart has one. */
  downloadUrl: string;
  /** Same file with the video kept, when that is a different URL. */
  videoUrl: string | null;
  /** Same-origin proxied album cover image URL, or null when absent. */
  albumArtUrl: string | null;
  pageUrl: string;
};

export type EnchorPage = {
  total: number;
  page: number;
  hits: DrumChartHit[];
};

const DIFFICULTY_ORDER: DrumDifficultyId[] = ["easy", "medium", "hard", "expert", "expert+"];

const DIFFICULTY_LABEL: Record<DrumDifficultyId, string> = {
  easy: "Fácil",
  medium: "Médio",
  hard: "Difícil",
  expert: "Expert",
  "expert+": "Expert+",
};

export function mapEnchorSearch(payload: unknown): EnchorPage {
  if (!isRecord(payload) || !Array.isArray(payload.data)) {
    throw new Error("Resposta de busca do Enchor em formato inesperado.");
  }
  const hits: DrumChartHit[] = [];
  for (const item of payload.data) {
    const hit = mapHit(item);
    if (hit) hits.push(hit);
  }
  return {
    total: typeof payload.found === "number" && Number.isFinite(payload.found) ? payload.found : hits.length,
    page: typeof payload.page === "number" && Number.isFinite(payload.page) ? payload.page : 1,
    hits,
  };
}

export function formatDuration(ms: number | null): string {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return "—";
  const total = Math.round(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function sngFileName(hit: Pick<DrumChartHit, "artist" | "title">): string {
  const raw = `${hit.artist} - ${hit.title}`.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();
  return `${raw || "chart"}.sng`;
}

function mapHit(value: unknown): DrumChartHit | null {
  if (!isRecord(value)) return null;
  const md5 = typeof value.md5 === "string" ? value.md5.trim().toLowerCase() : "";
  if (!/^[a-f0-9]{32}$/.test(md5)) return null;
  const title = text(value.name) || "Sem título";
  const artist = text(value.artist);
  const charter = text(value.charter);
  const durationMs = typeof value.song_length === "number" && Number.isFinite(value.song_length) ? value.song_length : null;
  const encoderVersion = typeof value.encoderVersion === "number" && value.encoderVersion > 0 ? Math.floor(value.encoderVersion) : 0;
  const hasVideo = value.hasVideoBackground === true;
  const albumArtMd5 = typeof value.albumArtMd5 === "string" ? value.albumArtMd5.trim().toLowerCase() : "";
  const coverUrl = /^[a-f0-9]{32}$/.test(albumArtMd5) ? albumArtUrl(albumArtMd5) : null;
  const notes = isRecord(value.notesData) ? value.notesData : null;
  const has2x = notes?.has2xKick === true;
  return {
    md5,
    title,
    artist,
    charter,
    durationMs,
    durationLabel: formatDuration(durationMs),
    difficulties: drumDifficulties(notes, has2x),
    encoderVersion,
    hasVideo,
    downloadUrl: sngDownloadUrl(md5, encoderVersion, hasVideo),
    videoUrl: hasVideo ? sngDownloadUrl(md5, encoderVersion, false) : null,
    albumArtUrl: coverUrl,
    pageUrl: chartPageUrl(md5),
  };
}

function drumDifficulties(notes: Record<string, unknown> | null, has2x: boolean): DrumChartHit["difficulties"] {
  const present = new Set<DrumDifficultyId>();
  const counts = notes && Array.isArray(notes.noteCounts) ? notes.noteCounts : [];
  for (const item of counts) {
    if (!isRecord(item) || item.instrument !== "drums") continue;
    const id = item.difficulty;
    if (id === "easy" || id === "medium" || id === "hard" || id === "expert") present.add(id);
  }
  if (has2x) present.add("expert+");
  return DIFFICULTY_ORDER.filter((id) => present.has(id)).map((id) => ({ id, label: DIFFICULTY_LABEL[id] }));
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
