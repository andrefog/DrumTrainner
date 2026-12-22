import { resolvePublicAssetUrl } from "../audio/startScreenTheme";
import { CANONICAL_HIGHWAY_VOICES } from "../theme/types";
import type { PieceId } from "../types/score";

/** Canonical 9 acoustic drum voices from references/midi-mapping-alesis-nitro-pro.md. */
export const CANONICAL_DRUM_SAMPLE_VOICES = CANONICAL_HIGHWAY_VOICES;
export type CanonicalDrumSampleVoice = (typeof CANONICAL_DRUM_SAMPLE_VOICES)[number];

export type DrumVelocityLayer = "soft" | "normal" | "accent";
export const DRUM_VELOCITY_LAYERS: readonly DrumVelocityLayer[] = ["soft", "normal", "accent"];

export const DEFAULT_ACOUSTIC_MANIFEST_PATH = "samples/kit-acoustic/manifest.json";
export const DEFAULT_SILENCE_THRESHOLD = 0.004;
export const DEFAULT_MAX_TRIM_SEC = 0.08;
const MAX_MANIFEST_BYTES = 128 * 1024;
const MAX_VARIATIONS_PER_LAYER = 16;
const PRE_ATTACK_MARGIN_SEC = 0.0005;
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

const ALLOWED_MANIFEST_VOICES = new Set<string>([...CANONICAL_DRUM_SAMPLE_VOICES, "hihat_pedal"]);

export type SampleFileDescriptor = {
  readonly file: string;
  readonly startOffsetSec?: number;
  readonly gain: number;
};

export type NormalizedVoiceManifest = {
  readonly layers: Readonly<Record<DrumVelocityLayer, readonly SampleFileDescriptor[]>>;
  readonly trimLeadingSilence: boolean;
};

export type NormalizedSampleManifest = {
  readonly version: number;
  readonly kitId: string;
  readonly name: string;
  readonly trimLeadingSilence: boolean;
  readonly silenceThreshold: number;
  readonly maxTrimSec: number;
  readonly voices: Readonly<Partial<Record<PieceId, NormalizedVoiceManifest>>>;
};

export type AudioBufferLike = {
  readonly length: number;
  readonly numberOfChannels: number;
  readonly sampleRate: number;
  readonly duration: number;
  getChannelData(channel: number): Float32Array;
};

/** Resolve the default acoustic kit manifest URL safely against Vite BASE_URL (root or subpath). */
export function resolveDefaultManifestUrl(relativePath = DEFAULT_ACOUSTIC_MANIFEST_PATH): string {
  return resolvePublicAssetUrl(relativePath);
}

/** Reject path traversal, external origins, or control characters in manifest sample filenames. */
export function isSafeRelativeSamplePath(file: unknown): file is string {
  if (typeof file !== "string") return false;
  const trimmed = file.trim();
  if (!trimmed || trimmed.length > 200) return false;
  if (trimmed.startsWith("/") || trimmed.startsWith("\\")) return false;
  if (trimmed.includes("\\") || trimmed.includes("..") || trimmed.includes(":")) return false;
  if (hasControlChar(trimmed)) return false;
  return true;
}

function hasControlChar(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

/** Join a validated relative sample path against the directory containing `manifestUrl`. */
export function resolveSampleFileUrl(manifestUrl: string, relativeFile: string): string | null {
  if (!isSafeRelativeSamplePath(relativeFile)) return null;
  const cleanFile = relativeFile.trim().replace(/^\.\//, "");
  const queryIdx = manifestUrl.indexOf("?");
  const basePath = queryIdx >= 0 ? manifestUrl.slice(0, queryIdx) : manifestUrl;
  const slashIdx = basePath.lastIndexOf("/");
  const dir = slashIdx >= 0 ? basePath.slice(0, slashIdx + 1) : "";
  return `${dir}${cleanFile}`;
}

/** True when a Content-Type header clearly indicates an HTML/SPA page rather than JSON or audio. */
export function isHtmlContentType(contentType: string | null | undefined): boolean {
  if (!contentType) return false;
  const lower = contentType.toLowerCase();
  return lower.includes("text/html") || lower.includes("application/xhtml");
}

/** True when a Content-Type header indicates non-audio text/markup (e.g. Cloudflare Pages SPA fallback). */
export function isNonAudioContentType(contentType: string | null | undefined): boolean {
  if (!contentType) return false;
  const lower = contentType.toLowerCase();
  return (
    isHtmlContentType(lower) ||
    lower.includes("text/plain") ||
    lower.includes("application/json") ||
    lower.includes("text/javascript") ||
    lower.includes("application/javascript")
  );
}

/** Inspect leading bytes of an ArrayBuffer to catch HTML 200 SPA responses even without Content-Type. */
export function looksLikeHtmlPayload(bytes: ArrayBuffer): boolean {
  if (bytes.byteLength === 0) return true;
  const view = new Uint8Array(bytes, 0, Math.min(bytes.byteLength, 96));
  let start = 0;
  // Skip UTF-8 BOM if present
  if (view.length >= 3 && view[0] === 0xef && view[1] === 0xbb && view[2] === 0xbf) {
    start = 3;
  }
  while (start < view.length && (view[start] === 0x20 || view[start] === 0x09 || view[start] === 0x0a || view[start] === 0x0d)) {
    start += 1;
  }
  if (start >= view.length || view[start] !== 0x3c /* '<' */) return false;
  let snippet = "";
  const end = Math.min(view.length, start + 16);
  for (let i = start; i < end; i++) {
    snippet += String.fromCharCode(view[i]);
  }
  const lower = snippet.toLowerCase();
  return (
    lower.startsWith("<!doctype") ||
    lower.startsWith("<html") ||
    lower.startsWith("<head") ||
    lower.startsWith("<body") ||
    lower.startsWith("<meta") ||
    lower.startsWith("<script") ||
    lower.startsWith("<?xml")
  );
}

/** Safely parse and normalize a kit manifest JSON string. Returns null on invalid/HTML input. */
export function parseSampleManifestText(rawText: string): NormalizedSampleManifest | null {
  if (typeof rawText !== "string") return null;
  const trimmed = rawText.trim();
  if (!trimmed || trimmed.length > MAX_MANIFEST_BYTES || trimmed.startsWith("<")) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed, (key, value) => (FORBIDDEN_KEYS.has(key) ? undefined : value));
  } catch {
    return null;
  }
  return normalizeSampleManifest(parsed);
}

/** Validate and normalize an already-parsed manifest object. */
export function normalizeSampleManifest(raw: unknown): NormalizedSampleManifest | null {
  if (!isRecord(raw) || !isRecord(raw.voices)) return null;

  const trimLeadingSilence = typeof raw.trimLeadingSilence === "boolean" ? raw.trimLeadingSilence : true;
  const silenceThreshold = clampNumber(raw.silenceThreshold, 0.0001, 0.2, DEFAULT_SILENCE_THRESHOLD);
  const maxTrimSec = clampNumber(raw.maxTrimSec, 0, 0.5, DEFAULT_MAX_TRIM_SEC);
  const version = typeof raw.version === "number" && Number.isFinite(raw.version) ? raw.version : 1;
  const kitId = typeof raw.kitId === "string" && raw.kitId.trim() ? raw.kitId.trim().slice(0, 64) : "kit-acoustic";
  const name = typeof raw.name === "string" && raw.name.trim() ? raw.name.trim().slice(0, 80) : "Kit Acústico";

  const voices: Partial<Record<PieceId, NormalizedVoiceManifest>> = {};
  for (const [voiceKey, voiceValue] of Object.entries(raw.voices)) {
    if (!ALLOWED_MANIFEST_VOICES.has(voiceKey)) continue;
    const normalized = normalizeVoiceEntry(voiceValue, trimLeadingSilence);
    if (normalized) {
      voices[voiceKey as PieceId] = normalized;
    }
  }

  return {
    version,
    kitId,
    name,
    trimLeadingSilence,
    silenceThreshold,
    maxTrimSec,
    voices,
  };
}

/**
 * Scan the leading frames of a decoded AudioBuffer and return a clean start offset in seconds
 * so silent padding at the start of a sample does not soften or delay the rhythmic transient.
 */
export function findLeadingSilenceOffsetSec(
  buffer: AudioBufferLike,
  options?: { threshold?: number; maxTrimSec?: number },
): number {
  const sampleRate = buffer.sampleRate;
  if (!(sampleRate > 0) || buffer.length <= 1 || buffer.numberOfChannels <= 0) return 0;
  const threshold = clampNumber(options?.threshold, 0.0001, 0.5, DEFAULT_SILENCE_THRESHOLD);
  const maxTrimSec = clampNumber(options?.maxTrimSec, 0, 1, DEFAULT_MAX_TRIM_SEC);
  if (maxTrimSec <= 0) return 0;

  const maxFrames = Math.min(buffer.length, Math.floor(maxTrimSec * sampleRate));
  if (maxFrames <= 0) return 0;

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    channels.push(buffer.getChannelData(ch));
  }

  let firstActive = -1;
  for (let i = 0; i < maxFrames; i++) {
    for (let ch = 0; ch < channels.length; ch++) {
      if (Math.abs(channels[ch][i] ?? 0) >= threshold) {
        firstActive = i;
        break;
      }
    }
    if (firstActive >= 0) break;
  }

  if (firstActive <= 0) return 0;
  const marginFrames = Math.floor(PRE_ATTACK_MARGIN_SEC * sampleRate);
  const startFrame = Math.max(0, firstActive - marginFrames);
  const offsetSec = startFrame / sampleRate;
  const safeMax = Math.max(0, buffer.duration - 0.002);
  return Math.min(offsetSec, safeMax);
}

/**
 * In-memory fetch cache for manifest JSON and raw sample ArrayBuffers.
 * Stores negative results (`null`) so missing files (404 or Cloudflare SPA HTML 200)
 * are never re-fetched repeatedly during playback.
 */
export class SampleAssetCache {
  private manifests = new Map<string, Promise<NormalizedSampleManifest | null>>();
  private files = new Map<string, Promise<ArrayBuffer | null>>();

  fetchManifest(manifestUrl: string, fetchImpl: typeof fetch): Promise<NormalizedSampleManifest | null> {
    const existing = this.manifests.get(manifestUrl);
    if (existing) return existing;
    const task = loadManifestSafe(manifestUrl, fetchImpl);
    this.manifests.set(manifestUrl, task);
    return task;
  }

  fetchAudioBytes(fileUrl: string, fetchImpl: typeof fetch): Promise<ArrayBuffer | null> {
    const existing = this.files.get(fileUrl);
    if (existing) return existing;
    const task = loadAudioBytesSafe(fileUrl, fetchImpl);
    this.files.set(fileUrl, task);
    return task;
  }

  clear(): void {
    this.manifests.clear();
    this.files.clear();
  }
}

export const SHARED_SAMPLE_ASSET_CACHE = new SampleAssetCache();

async function loadManifestSafe(
  manifestUrl: string,
  fetchImpl: typeof fetch,
): Promise<NormalizedSampleManifest | null> {
  try {
    const response = await fetchImpl(manifestUrl, { credentials: "same-origin" });
    if (!response.ok) return null;
    if (isHtmlContentType(response.headers?.get?.("content-type"))) return null;
    const text = await response.text();
    return parseSampleManifestText(text);
  } catch {
    return null;
  }
}

async function loadAudioBytesSafe(
  fileUrl: string,
  fetchImpl: typeof fetch,
): Promise<ArrayBuffer | null> {
  try {
    const response = await fetchImpl(fileUrl, { credentials: "same-origin" });
    if (!response.ok) return null;
    if (isNonAudioContentType(response.headers?.get?.("content-type"))) return null;
    const bytes = await response.arrayBuffer();
    if (!bytes || bytes.byteLength === 0) return null;
    if (looksLikeHtmlPayload(bytes)) return null;
    return bytes;
  } catch {
    return null;
  }
}

function normalizeVoiceEntry(
  raw: unknown,
  defaultTrim: boolean,
): NormalizedVoiceManifest | null {
  // Single file or array of files -> placed in "normal" pool (soft/accent borrow from it cleanly)
  if (typeof raw === "string" || Array.isArray(raw)) {
    const normal = normalizeFileList(raw);
    if (normal.length === 0) return null;
    return {
      layers: { soft: [], normal, accent: [] },
      trimLeadingSilence: defaultTrim,
    };
  }

  if (!isRecord(raw)) return null;

  // Single descriptor object `{ file: "kick.wav", startOffsetSec?: ..., gain?: ... }`
  if (typeof raw.file === "string") {
    const item = normalizeFileDescriptor(raw);
    if (!item) return null;
    return {
      layers: { soft: [], normal: [item], accent: [] },
      trimLeadingSilence: typeof raw.trimLeadingSilence === "boolean" ? raw.trimLeadingSilence : defaultTrim,
    };
  }

  // Velocity-layered object `{ soft?: ..., normal?: ..., accent?: ... }`
  const defaultOffset =
    typeof raw.startOffsetSec === "number" && Number.isFinite(raw.startOffsetSec) && raw.startOffsetSec >= 0
      ? raw.startOffsetSec
      : undefined;
  const defaultGain = clampNumber(raw.gain, 0.05, 4, 1);
  const soft = normalizeFileList(raw.soft, defaultOffset, defaultGain);
  const normal = normalizeFileList(raw.normal, defaultOffset, defaultGain);
  const accent = normalizeFileList(raw.accent, defaultOffset, defaultGain);
  if (soft.length === 0 && normal.length === 0 && accent.length === 0) return null;

  return {
    layers: { soft, normal, accent },
    trimLeadingSilence: typeof raw.trimLeadingSilence === "boolean" ? raw.trimLeadingSilence : defaultTrim,
  };
}

function normalizeFileList(
  raw: unknown,
  defaultOffset?: number,
  defaultGain = 1,
): SampleFileDescriptor[] {
  if (raw == null) return [];
  const items = Array.isArray(raw) ? raw : [raw];
  const out: SampleFileDescriptor[] = [];
  for (const item of items) {
    if (out.length >= MAX_VARIATIONS_PER_LAYER) break;
    const desc = normalizeFileDescriptor(item, defaultOffset, defaultGain);
    if (desc) out.push(desc);
  }
  return out;
}

function normalizeFileDescriptor(
  raw: unknown,
  defaultOffset?: number,
  defaultGain = 1,
): SampleFileDescriptor | null {
  if (typeof raw === "string") {
    if (!isSafeRelativeSamplePath(raw)) return null;
    return {
      file: raw.trim(),
      ...(defaultOffset !== undefined ? { startOffsetSec: defaultOffset } : {}),
      gain: defaultGain,
    };
  }
  if (!isRecord(raw) || !isSafeRelativeSamplePath(raw.file)) return null;
  const startOffsetSec =
    typeof raw.startOffsetSec === "number" && Number.isFinite(raw.startOffsetSec) && raw.startOffsetSec >= 0
      ? raw.startOffsetSec
      : defaultOffset;
  const gain = clampNumber(raw.gain, 0.05, 4, defaultGain);
  return {
    file: raw.file.trim(),
    ...(startOffsetSec !== undefined ? { startOffsetSec } : {}),
    gain,
  };
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
