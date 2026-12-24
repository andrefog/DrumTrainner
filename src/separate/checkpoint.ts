import type { Stereo } from "./audio";

/**
 * Bump when the checkpoint schema or PCM encoding changes so older incompatible
 * checkpoints are automatically discarded without surfacing an error.
 */
export const CHECKPOINT_FORMAT_VERSION = 1;

/**
 * Maximum number of partial (abandoned/in-progress) song checkpoints retained
 * simultaneously in IndexedDB (LRU by `updatedAt`).
 *
 * For a ~5:30 song (44.1 kHz stereo, 4 stems), one full checkpoint peak is
 * ~236 MB (scaled Int16 PCM chunks + 3.1 MB Float32 overlap tail), so retaining
 * at most 2 partial checkpoints caps worst-case abandoned storage to ~472 MB
 * while still letting the user switch songs once without losing progress.
 */
export const MAX_ABANDONED_CHECKPOINTS = 2;

export const CHECKPOINT_QUOTA_WARNING =
  "Espaço insuficiente no dispositivo para salvar o progresso parcial. A separação vai continuar sem checkpoint.";

export function separateButtonLabel(
  separating: boolean,
  resumeCheckpoint?: Pick<CheckpointSummary, "completedSegments" | "totalSegments"> | null,
): string {
  if (separating) return "Separando trilhas…";
  if (resumeCheckpoint && resumeCheckpoint.completedSegments > 0 && resumeCheckpoint.totalSegments > 0) {
    return `Continuar separação (${resumeCheckpoint.completedSegments}/${resumeCheckpoint.totalSegments})`;
  }
  return "Separar trilhas";
}

const DB_NAME = "drumtrainner-separation-checkpoints";
const DB_VERSION = 1;
const META_STORE = "meta";
const CHUNK_STORE = "chunks";
const CHUNK_BY_HASH_INDEX = "byHash";

const NUM_TRACKS = 4;
const CHANNELS_PER_TRACK = 2;
const TOTAL_CHANNELS = NUM_TRACKS * CHANNELS_PER_TRACK;
const INT16_MAX = 32767;
const MIN_SCALE = 1e-6;

export type CheckpointSignature = {
  readonly formatVersion: number;
  readonly modelId: string;
  readonly sampleRate: number;
  readonly trainingSamples: number;
  readonly segmentOverlap: number;
  readonly stride: number;
  readonly totalSamples: number;
  readonly originalLength: number;
  readonly totalSegments: number;
};

export type CheckpointSummary = {
  readonly hash: string;
  readonly completedSegments: number;
  readonly totalSegments: number;
  readonly updatedAt: number;
};

export type CheckpointMeta = CheckpointSignature & {
  readonly hash: string;
  readonly completedSegments: number;
  readonly tailStart: number;
  readonly tailLength: number;
  /** Exact Float32 overlap-add accumulator tail (8 channels * tailLength float32s). */
  readonly tailOutputs: ArrayBuffer;
  /** Exact Float32 overlap-add weight tail (tailLength float32s). */
  readonly tailWeights: ArrayBuffer;
  readonly updatedAt: number;
};

export type CheckpointChunk = {
  readonly id: string;
  readonly hash: string;
  readonly segmentIndex: number;
  readonly startSample: number;
  readonly sampleCount: number;
  /** Scaled Int16 PCM: 8 planar channels (4 stems * L/R) * sampleCount int16s. */
  readonly pcm16: ArrayBuffer;
  /** 8 float32 peak scales (one per planar channel) for >96 dB SNR reconstruction without clipping. */
  readonly scales: ArrayBuffer;
};

export type CheckpointStorage = {
  readMeta(hash: string): Promise<CheckpointMeta | null>;
  commitSegment(meta: CheckpointMeta, chunk: CheckpointChunk): Promise<void>;
  readChunk(hash: string, segmentIndex: number): Promise<CheckpointChunk | null>;
  deleteCheckpoint(hash: string): Promise<void>;
  listMetas(): Promise<CheckpointMeta[]>;
  clearAll(): Promise<void>;
};

export type SegmentPlan = {
  readonly stride: number;
  readonly totalSegments: number;
  readonly tailMax: number;
};

export type SegmentBounds = {
  readonly start: number;
  readonly end: number;
  readonly segmentLength: number;
  readonly finalizeLen: number;
  readonly nextTailStart: number;
  readonly nextTailLen: number;
};

export function chunkRecordId(hash: string, segmentIndex: number): string {
  return `${hash}:${segmentIndex}`;
}

export function computeSegmentPlan(
  totalSamples: number,
  trainingSamples: number,
  segmentOverlap: number,
): SegmentPlan {
  if (!(totalSamples > 0) || !(trainingSamples > 0)) {
    throw new Error("Parâmetros de segmento inválidos.");
  }
  const stride = Math.max(1, Math.floor(trainingSamples * (1 - segmentOverlap)));
  const totalSegments = Math.max(1, Math.ceil(totalSamples / stride));
  const tailMax = Math.max(0, trainingSamples - stride);
  return { stride, totalSegments, tailMax };
}

export function segmentBounds(
  segmentIndex: number,
  totalSegments: number,
  totalSamples: number,
  trainingSamples: number,
  stride: number,
): SegmentBounds {
  const start = segmentIndex * stride;
  const end = Math.min(start + trainingSamples, totalSamples);
  const segmentLength = Math.max(0, end - start);
  const isLast = segmentIndex >= totalSegments - 1;
  if (isLast) {
    return {
      start,
      end,
      segmentLength,
      finalizeLen: segmentLength,
      nextTailStart: totalSamples,
      nextTailLen: 0,
    };
  }
  const nextStart = (segmentIndex + 1) * stride;
  const finalizeEnd = Math.min(nextStart, end);
  const finalizeLen = Math.max(0, finalizeEnd - start);
  const nextTailLen = Math.max(0, end - finalizeEnd);
  return {
    start,
    end,
    segmentLength,
    finalizeLen,
    nextTailStart: finalizeEnd,
    nextTailLen,
  };
}

export function buildCheckpointSignature(params: {
  modelId: string;
  sampleRate: number;
  trainingSamples: number;
  segmentOverlap: number;
  totalSamples: number;
  originalLength: number;
}): CheckpointSignature {
  const plan = computeSegmentPlan(params.totalSamples, params.trainingSamples, params.segmentOverlap);
  return {
    formatVersion: CHECKPOINT_FORMAT_VERSION,
    modelId: params.modelId,
    sampleRate: params.sampleRate,
    trainingSamples: params.trainingSamples,
    segmentOverlap: params.segmentOverlap,
    stride: plan.stride,
    totalSamples: params.totalSamples,
    originalLength: params.originalLength,
    totalSegments: plan.totalSegments,
  };
}

export function isCheckpointMetaCompatible(
  meta: unknown,
  hash: string,
  expected: CheckpointSignature,
): meta is CheckpointMeta {
  if (!meta || typeof meta !== "object") return false;
  const candidate = meta as Partial<CheckpointMeta>;
  if (
    candidate.hash !== hash ||
    candidate.formatVersion !== expected.formatVersion ||
    candidate.modelId !== expected.modelId ||
    candidate.sampleRate !== expected.sampleRate ||
    candidate.trainingSamples !== expected.trainingSamples ||
    candidate.segmentOverlap !== expected.segmentOverlap ||
    candidate.stride !== expected.stride ||
    candidate.totalSamples !== expected.totalSamples ||
    candidate.originalLength !== expected.originalLength ||
    candidate.totalSegments !== expected.totalSegments
  ) {
    return false;
  }
  if (
    typeof candidate.completedSegments !== "number" ||
    !Number.isInteger(candidate.completedSegments) ||
    candidate.completedSegments < 1 ||
    candidate.completedSegments > expected.totalSegments
  ) {
    return false;
  }
  const lastBounds = segmentBounds(
    candidate.completedSegments - 1,
    expected.totalSegments,
    expected.totalSamples,
    expected.trainingSamples,
    expected.stride,
  );
  if (candidate.tailStart !== lastBounds.nextTailStart || candidate.tailLength !== lastBounds.nextTailLen) {
    return false;
  }
  const expectedOutputsBytes = TOTAL_CHANNELS * lastBounds.nextTailLen * Float32Array.BYTES_PER_ELEMENT;
  const expectedWeightsBytes = lastBounds.nextTailLen * Float32Array.BYTES_PER_ELEMENT;
  if (
    !(candidate.tailOutputs instanceof ArrayBuffer) ||
    candidate.tailOutputs.byteLength !== expectedOutputsBytes ||
    !(candidate.tailWeights instanceof ArrayBuffer) ||
    candidate.tailWeights.byteLength !== expectedWeightsBytes
  ) {
    return false;
  }
  return typeof candidate.updatedAt === "number" && Number.isFinite(candidate.updatedAt);
}

export function isCheckpointChunkValid(
  chunk: unknown,
  hash: string,
  segmentIndex: number,
  expectedStart: number,
  expectedCount: number,
): chunk is CheckpointChunk {
  if (!chunk || typeof chunk !== "object") return false;
  const candidate = chunk as Partial<CheckpointChunk>;
  return (
    candidate.id === chunkRecordId(hash, segmentIndex) &&
    candidate.hash === hash &&
    candidate.segmentIndex === segmentIndex &&
    candidate.startSample === expectedStart &&
    candidate.sampleCount === expectedCount &&
    candidate.pcm16 instanceof ArrayBuffer &&
    candidate.pcm16.byteLength === TOTAL_CHANNELS * expectedCount * Int16Array.BYTES_PER_ELEMENT &&
    candidate.scales instanceof ArrayBuffer &&
    candidate.scales.byteLength === TOTAL_CHANNELS * Float32Array.BYTES_PER_ELEMENT
  );
}

/**
 * Encodes finalized normalized stereo samples `[0 .. sampleCount - 1]` for all 4 stems
 * into compact scaled Int16 PCM (50% smaller than Float32, >96 dB SNR, zero clipping).
 */
export function encodeChunkInt16(
  winLeft: readonly Float32Array[],
  winRight: readonly Float32Array[],
  sampleCount: number,
  hash: string,
  segmentIndex: number,
  startSample: number,
): CheckpointChunk {
  const pcm16 = new Int16Array(TOTAL_CHANNELS * sampleCount);
  const scales = new Float32Array(TOTAL_CHANNELS);

  for (let t = 0; t < NUM_TRACKS; t++) {
    const channels = [winLeft[t], winRight[t]];
    for (let c = 0; c < CHANNELS_PER_TRACK; c++) {
      const chIdx = t * CHANNELS_PER_TRACK + c;
      const src = channels[c];
      let maxAbs = 0;
      for (let i = 0; i < sampleCount; i++) {
        const a = Math.abs(src[i]);
        if (a > maxAbs) maxAbs = a;
      }
      const scale = maxAbs > MIN_SCALE ? maxAbs : MIN_SCALE;
      scales[chIdx] = scale;
      const inv = INT16_MAX / scale;
      const base = chIdx * sampleCount;
      for (let i = 0; i < sampleCount; i++) {
        const scaled = Math.round(src[i] * inv);
        pcm16[base + i] = scaled > INT16_MAX ? INT16_MAX : scaled < -INT16_MAX ? -INT16_MAX : scaled;
      }
    }
  }

  return {
    id: chunkRecordId(hash, segmentIndex),
    hash,
    segmentIndex,
    startSample,
    sampleCount,
    pcm16: pcm16.buffer,
    scales: scales.buffer,
  };
}

/**
 * Decodes one scaled Int16 chunk directly into the pre-allocated destination stems,
 * clipping writes at `maxLength` so the assembled stems need no trailing `.slice()` copy.
 */
export function decodeChunkInt16(
  chunk: CheckpointChunk,
  targets: readonly [Stereo, Stereo, Stereo, Stereo],
  maxLength: number,
): void {
  const writeCount = Math.max(0, Math.min(chunk.sampleCount, maxLength - chunk.startSample));
  if (writeCount <= 0) return;

  const pcm16 = new Int16Array(chunk.pcm16);
  const scales = new Float32Array(chunk.scales);
  const stride = chunk.sampleCount;

  for (let t = 0; t < NUM_TRACKS; t++) {
    const dstChannels = [targets[t].left, targets[t].right];
    for (let c = 0; c < CHANNELS_PER_TRACK; c++) {
      const chIdx = t * CHANNELS_PER_TRACK + c;
      const factor = scales[chIdx] / INT16_MAX;
      const base = chIdx * stride;
      const dst = dstChannels[c];
      const dstOffset = chunk.startSample;
      for (let i = 0; i < writeCount; i++) {
        dst[dstOffset + i] = pcm16[base + i] * factor;
      }
    }
  }
}

export function packTailOutputs(
  winLeft: readonly Float32Array[],
  winRight: readonly Float32Array[],
  fromOffset: number,
  tailLength: number,
): ArrayBuffer {
  const packed = new Float32Array(TOTAL_CHANNELS * tailLength);
  if (tailLength <= 0) return packed.buffer;
  for (let t = 0; t < NUM_TRACKS; t++) {
    const leftIdx = t * CHANNELS_PER_TRACK;
    const rightIdx = leftIdx + 1;
    packed.set(winLeft[t].subarray(fromOffset, fromOffset + tailLength), leftIdx * tailLength);
    packed.set(winRight[t].subarray(fromOffset, fromOffset + tailLength), rightIdx * tailLength);
  }
  return packed.buffer;
}

export function unpackTailOutputs(
  buffer: ArrayBuffer,
  winLeft: readonly Float32Array[],
  winRight: readonly Float32Array[],
  tailLength: number,
): void {
  if (tailLength <= 0) return;
  const packed = new Float32Array(buffer);
  for (let t = 0; t < NUM_TRACKS; t++) {
    const leftIdx = t * CHANNELS_PER_TRACK;
    const rightIdx = leftIdx + 1;
    winLeft[t].set(packed.subarray(leftIdx * tailLength, (leftIdx + 1) * tailLength), 0);
    winRight[t].set(packed.subarray(rightIdx * tailLength, (rightIdx + 1) * tailLength), 0);
  }
}

export function packTailWeights(winWeights: Float32Array, fromOffset: number, tailLength: number): ArrayBuffer {
  const packed = new Float32Array(tailLength);
  if (tailLength > 0) {
    packed.set(winWeights.subarray(fromOffset, fromOffset + tailLength), 0);
  }
  return packed.buffer;
}

export function isQuotaError(error: unknown): boolean {
  if (!error) return false;
  if (typeof error === "object") {
    const candidate = error as { name?: unknown; code?: unknown; message?: unknown };
    if (
      candidate.name === "QuotaExceededError" ||
      candidate.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
      candidate.code === 22 ||
      candidate.code === 1014
    ) {
      return true;
    }
    if (typeof candidate.message === "string" && /quota|storage.*full|disk.*full/i.test(candidate.message)) {
      return true;
    }
  }
  return typeof error === "string" && /quota/i.test(error);
}

/**
 * Deletes abandoned checkpoints beyond `maxCheckpoints` (LRU by `updatedAt`),
 * never evicting `keepHash`.
 */
export async function pruneCheckpointsToLimit(
  storage: CheckpointStorage,
  keepHash: string,
  maxCheckpoints = MAX_ABANDONED_CHECKPOINTS,
): Promise<number> {
  const metas = await storage.listMetas();
  const others = metas
    .filter((item) => item.hash !== keepHash)
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const allowedOthers = Math.max(0, maxCheckpoints - 1);
  const victims = others.slice(allowedOthers);
  for (const victim of victims) {
    await storage.deleteCheckpoint(victim.hash);
  }
  return victims.length;
}

/** Deletes all checkpoints belonging to other songs (used on QuotaExceededError recovery). */
export async function pruneOtherCheckpoints(
  storage: CheckpointStorage,
  keepHash: string,
): Promise<number> {
  return pruneCheckpointsToLimit(storage, keepHash, 1);
}

/**
 * Lightweight main-thread inspection used when opening a song: reads only `meta`
 * without decoding the full audio file. Discards clearly incompatible/corrupt entries silently.
 */
export async function peekCheckpointSummary(
  hash: string,
  modelId: string,
  storage: CheckpointStorage = createIndexedDbCheckpointStorage(),
): Promise<CheckpointSummary | null> {
  if (!hash) return null;
  let meta: CheckpointMeta | null;
  try {
    meta = await storage.readMeta(hash);
  } catch {
    return null;
  }
  if (!meta) return null;
  const validShape =
    meta.hash === hash &&
    meta.formatVersion === CHECKPOINT_FORMAT_VERSION &&
    meta.modelId === modelId &&
    typeof meta.completedSegments === "number" &&
    Number.isInteger(meta.completedSegments) &&
    typeof meta.totalSegments === "number" &&
    Number.isInteger(meta.totalSegments) &&
    meta.totalSegments >= 1 &&
    meta.completedSegments >= 1 &&
    meta.completedSegments <= meta.totalSegments &&
    typeof meta.totalSamples === "number" &&
    meta.totalSamples > 0 &&
    typeof meta.originalLength === "number" &&
    meta.originalLength > 0;
  if (!validShape) {
    await storage.deleteCheckpoint(hash).catch(() => {});
    return null;
  }
  return {
    hash: meta.hash,
    completedSegments: meta.completedSegments,
    totalSegments: meta.totalSegments,
    updatedAt: meta.updatedAt,
  };
}

export async function deleteCheckpointByHash(
  hash: string,
  storage: CheckpointStorage = createIndexedDbCheckpointStorage(),
): Promise<void> {
  if (!hash) return;
  await storage.deleteCheckpoint(hash).catch(() => {});
}

export async function clearCheckpoints(
  storage: CheckpointStorage = createIndexedDbCheckpointStorage(),
): Promise<void> {
  await storage.clearAll().catch(() => {});
}

function openCheckpointDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB indisponível."));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: "hash" });
      }
      if (!db.objectStoreNames.contains(CHUNK_STORE)) {
        const chunks = db.createObjectStore(CHUNK_STORE, { keyPath: "id" });
        chunks.createIndex(CHUNK_BY_HASH_INDEX, "hash", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB"));
  });
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB"));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
  });
}

export function createIndexedDbCheckpointStorage(): CheckpointStorage {
  return {
    async readMeta(hash) {
      const db = await openCheckpointDb();
      try {
        const record = await requestToPromise<CheckpointMeta | undefined>(
          db.transaction(META_STORE, "readonly").objectStore(META_STORE).get(hash),
        );
        return record ?? null;
      } finally {
        db.close();
      }
    },

    async commitSegment(meta, chunk) {
      const db = await openCheckpointDb();
      try {
        const tx = db.transaction([META_STORE, CHUNK_STORE], "readwrite");
        tx.objectStore(CHUNK_STORE).put(chunk);
        tx.objectStore(META_STORE).put(meta);
        await transactionDone(tx);
      } finally {
        db.close();
      }
    },

    async readChunk(hash, segmentIndex) {
      const db = await openCheckpointDb();
      try {
        const record = await requestToPromise<CheckpointChunk | undefined>(
          db.transaction(CHUNK_STORE, "readonly").objectStore(CHUNK_STORE).get(chunkRecordId(hash, segmentIndex)),
        );
        return record ?? null;
      } finally {
        db.close();
      }
    },

    async deleteCheckpoint(hash) {
      const db = await openCheckpointDb();
      try {
        const tx = db.transaction([META_STORE, CHUNK_STORE], "readwrite");
        tx.objectStore(META_STORE).delete(hash);
        const index = tx.objectStore(CHUNK_STORE).index(CHUNK_BY_HASH_INDEX);
        const range = IDBKeyRange.only(hash);
        const cursorReq = index.openKeyCursor(range);
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (!cursor) return;
          tx.objectStore(CHUNK_STORE).delete(cursor.primaryKey);
          cursor.continue();
        };
        await transactionDone(tx);
      } finally {
        db.close();
      }
    },

    async listMetas() {
      const db = await openCheckpointDb();
      try {
        const rows = await requestToPromise<CheckpointMeta[]>(
          db.transaction(META_STORE, "readonly").objectStore(META_STORE).getAll(),
        );
        return rows ?? [];
      } finally {
        db.close();
      }
    },

    async clearAll() {
      const db = await openCheckpointDb();
      try {
        const tx = db.transaction([META_STORE, CHUNK_STORE], "readwrite");
        tx.objectStore(META_STORE).clear();
        tx.objectStore(CHUNK_STORE).clear();
        await transactionDone(tx);
      } finally {
        db.close();
      }
    },
  };
}
