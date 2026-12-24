import { CONSTANTS, prepareModelInput, standaloneIspec, standaloneMask } from "demucs-web";
import type { Stereo } from "./audio";
import {
  buildCheckpointSignature,
  CHECKPOINT_QUOTA_WARNING,
  decodeChunkInt16,
  encodeChunkInt16,
  isCheckpointChunkValid,
  isCheckpointMetaCompatible,
  isQuotaError,
  MAX_ABANDONED_CHECKPOINTS,
  packTailOutputs,
  packTailWeights,
  pruneCheckpointsToLimit,
  pruneOtherCheckpoints,
  segmentBounds,
  unpackTailOutputs,
  type CheckpointChunk,
  type CheckpointMeta,
  type CheckpointSignature,
  type CheckpointStorage,
} from "./checkpoint";

const NUM_TRACKS = 4;

export type SegmentResult = {
  /** Four stereo stems in `CONSTANTS.TRACKS` order: `[drums, bass, other, vocals]`. */
  readonly tracks: readonly [Stereo, Stereo, Stereo, Stereo];
};

export type SegmentRunner = (
  segLeft: Float32Array,
  segRight: Float32Array,
) => Promise<SegmentResult>;

export type StreamingProgress = {
  readonly progress: number;
  /** 1-indexed segment number currently being processed (or `totalSegments` when finished). */
  readonly currentSegment: number;
  readonly totalSegments: number;
  /** Number of segments durably completed (`0 .. totalSegments`). */
  readonly completedSegments: number;
  /** Number of segments loaded from checkpoint before this run started (`0` on fresh start). */
  readonly resumedFrom: number;
};

export type StreamingSeparationOutput = {
  readonly drums: Stereo;
  readonly bass: Stereo;
  readonly other: Stereo;
  readonly vocals: Stereo;
  readonly usedCheckpoint: boolean;
  readonly resumedFrom: number;
  readonly totalSegments: number;
};

type OrtTensorLike = {
  readonly dims: readonly number[];
  readonly data: unknown;
  dispose?: () => void;
};

type OrtLike<TTensor extends OrtTensorLike> = {
  Tensor: {
    new (type: "float32", data: Float32Array, dims: readonly number[]): TTensor;
  };
};

type OrtSessionLike<TTensor extends OrtTensorLike> = {
  readonly inputNames: readonly string[];
  readonly outputNames: readonly string[];
  run(feeds: Record<string, TTensor>): Promise<Record<string, OrtTensorLike>>;
};

/**
 * Runs a single HTDemucs ONNX segment using the exported `demucs-web` DSP helpers
 * (`prepareModelInput`, `standaloneMask`, `standaloneIspec`) and explicitly disposes
 * all input/output ONNX tensors in `finally` to avoid WebGPU/WASM buffer pile-up.
 */
export function createOnnxSegmentRunner<TTensor extends OrtTensorLike>(
  ort: OrtLike<TTensor>,
  session: OrtSessionLike<TTensor>,
): SegmentRunner {
  const { TRAINING_SAMPLES, MODEL_SPEC_BINS, MODEL_SPEC_FRAMES } = CONSTANTS;

  return async (segLeft, segRight) => {
    const input = prepareModelInput(segLeft, segRight);
    const waveformTensor = new ort.Tensor("float32", input.waveform, [1, 2, TRAINING_SAMPLES]);
    const magSpecTensor = new ort.Tensor("float32", input.magSpec, [1, 4, MODEL_SPEC_BINS, MODEL_SPEC_FRAMES]);
    let inferResults: Record<string, OrtTensorLike> | null = null;

    try {
      const feeds: Record<string, TTensor> = {};
      feeds[session.inputNames[0]] = waveformTensor;
      if (session.inputNames.length > 1) {
        feeds[session.inputNames[1]] = magSpecTensor;
      }

      inferResults = await session.run(feeds);

      let timeData: Float32Array | null = null;
      let timeShape: readonly number[] | null = null;
      let freqData: Float32Array | null = null;

      for (const name of session.outputNames) {
        const tensor = inferResults[name];
        if (!tensor) continue;
        if (tensor.dims.length === 4 && tensor.dims[2] === 2) {
          timeData = tensor.data as Float32Array;
          timeShape = tensor.dims;
        } else if (tensor.dims.length === 5 && tensor.dims[2] === 4) {
          freqData = tensor.data as Float32Array;
        }
      }

      if (!timeData || !timeShape) {
        throw new Error("Could not find time-domain output tensor");
      }

      const numChannels = timeShape[2];
      const samples = timeShape[3];
      const trackSpecs = freqData ? standaloneMask(freqData) : null;
      const tracks: Stereo[] = [];

      for (let t = 0; t < NUM_TRACKS; t++) {
        const freqOutput = trackSpecs ? standaloneIspec(trackSpecs[t], TRAINING_SAMPLES) : null;
        const left = new Float32Array(samples);
        const right = new Float32Array(samples);
        const leftBase = t * numChannels * samples;
        const rightBase = leftBase + samples;

        if (freqOutput) {
          for (let i = 0; i < samples; i++) {
            left[i] = timeData[leftBase + i] + (freqOutput.left[i] || 0);
            right[i] = timeData[rightBase + i] + (freqOutput.right[i] || 0);
          }
        } else {
          for (let i = 0; i < samples; i++) {
            left[i] = timeData[leftBase + i];
            right[i] = timeData[rightBase + i];
          }
        }
        tracks.push({ left, right });
      }

      return { tracks: tracks as unknown as readonly [Stereo, Stereo, Stereo, Stereo] };
    } finally {
      try {
        waveformTensor.dispose?.();
      } catch {
        /* ignore tensor dispose errors */
      }
      try {
        magSpecTensor.dispose?.();
      } catch {
        /* ignore tensor dispose errors */
      }
      if (inferResults) {
        for (const name of session.outputNames) {
          try {
            inferResults[name]?.dispose?.();
          } catch {
            /* ignore tensor dispose errors */
          }
        }
      }
    }
  };
}

/**
 * Validates whether a saved checkpoint for `hash` matches `signature` AND has all
 * committed chunks `0 .. completedSegments - 1` intact. Discards corrupt or
 * incompatible checkpoints silently and returns `null`.
 */
async function loadAndVerifyCheckpoint(
  storage: CheckpointStorage,
  hash: string,
  signature: CheckpointSignature,
): Promise<CheckpointMeta | null> {
  let meta: CheckpointMeta | null = null;
  try {
    meta = await storage.readMeta(hash);
  } catch {
    return null;
  }
  if (!meta) return null;

  if (!isCheckpointMetaCompatible(meta, hash, signature)) {
    await storage.deleteCheckpoint(hash).catch(() => {});
    return null;
  }

  try {
    for (let idx = 0; idx < meta.completedSegments; idx++) {
      const bounds = segmentBounds(
        idx,
        signature.totalSegments,
        signature.totalSamples,
        signature.trainingSamples,
        signature.stride,
      );
      const chunk = await storage.readChunk(hash, idx);
      if (!isCheckpointChunkValid(chunk, hash, idx, bounds.start, bounds.finalizeLen)) {
        await storage.deleteCheckpoint(hash).catch(() => {});
        return null;
      }
    }
  } catch {
    await storage.deleteCheckpoint(hash).catch(() => {});
    return null;
  }

  return meta;
}

/**
 * Windowed overlap-add HTDemucs separation with atomic per-segment IndexedDB checkpointing.
 *
 * Instead of allocating 4 full-song Float32 stereo output arrays + full-song weights
 * (~524 MB for a 5:30 song), keeps only a single `trainingSamples` rolling overlap window
 * (~15 MB), flushes each finalized segment immediately as a compact scaled Int16 chunk
 * (~4.1 MB) alongside the exact Float32 overlap tail (~3.1 MB) in one atomic transaction,
 * and assembles the exact-length output stems at the end.
 */
export const CHECKPOINT_STORAGE_WARNING =
  "Não foi possível salvar o progresso parcial no navegador. A separação vai continuar sem checkpoint.";

export async function separateWithCheckpoints(options: {
  hash: string;
  left: Float32Array;
  right: Float32Array;
  originalLength: number;
  modelId: string;
  runSegment: SegmentRunner;
  /** Optional lazy initializer invoked only when at least one segment still needs inference. */
  prepareRunner?: () => Promise<void>;
  storage: CheckpointStorage | null;
  signal?: AbortSignal;
  sampleRate?: number;
  trainingSamples?: number;
  segmentOverlap?: number;
  maxAbandonedCheckpoints?: number;
  onProgress?: (info: StreamingProgress) => void;
  onCheckpointWarning?: (message: string) => void;
  /** Called right after all segments finish so the caller can drop input buffers before final assembly. */
  onSegmentsFinished?: () => void;
}): Promise<StreamingSeparationOutput> {
  let inputLeft: Float32Array | null = options.left;
  let inputRight: Float32Array | null = options.right;
  const sampleRate = options.sampleRate ?? CONSTANTS.SAMPLE_RATE;
  const trainingSamples = options.trainingSamples ?? CONSTANTS.TRAINING_SAMPLES;
  const segmentOverlap = options.segmentOverlap ?? CONSTANTS.SEGMENT_OVERLAP;
  const maxAbandoned = options.maxAbandonedCheckpoints ?? MAX_ABANDONED_CHECKPOINTS;
  const totalSamples = Math.min(inputLeft.length, inputRight.length);
  const originalLength = Math.max(0, Math.min(options.originalLength, totalSamples));

  const signature = buildCheckpointSignature({
    modelId: options.modelId,
    sampleRate,
    trainingSamples,
    segmentOverlap,
    totalSamples,
    originalLength,
  });
  const { stride, totalSegments } = signature;

  // Allocate one reusable rolling overlap-add window instead of full-song Float32 arrays.
  const winLeft = Array.from({ length: NUM_TRACKS }, () => new Float32Array(trainingSamples));
  const winRight = Array.from({ length: NUM_TRACKS }, () => new Float32Array(trainingSamples));
  const winWeights = new Float32Array(trainingSamples);
  const segLeft = new Float32Array(trainingSamples);
  const segRight = new Float32Array(trainingSamples);

  let usingStorage = options.storage != null;
  const storage = options.storage;
  const inMemoryChunks: CheckpointChunk[] = [];
  let warningSent = false;
  let prunedOthersForQuota = false;

  const emitWarningOnce = (message: string) => {
    if (warningSent) return;
    warningSent = true;
    options.onCheckpointWarning?.(message);
  };

  let startSegment = 0;
  let carriedTailLen = 0;
  let resumedFrom = 0;

  if (usingStorage && storage) {
    const restored = await loadAndVerifyCheckpoint(storage, options.hash, signature);
    if (restored) {
      startSegment = restored.completedSegments;
      resumedFrom = restored.completedSegments;
      carriedTailLen = restored.tailLength;
      if (carriedTailLen > 0) {
        unpackTailOutputs(restored.tailOutputs, winLeft, winRight, carriedTailLen);
        winWeights.set(new Float32Array(restored.tailWeights), 0);
      }
    }
    await pruneCheckpointsToLimit(storage, options.hash, maxAbandoned).catch(() => {});
  }

  const checkAborted = () => {
    if (options.signal?.aborted) {
      const err = new Error("Separação cancelada.");
      err.name = "SeparationCancelledError";
      throw err;
    }
  };

  if (startSegment < totalSegments) {
    checkAborted();
    if (options.prepareRunner) {
      await options.prepareRunner();
      checkAborted();
    }
    options.onProgress?.({
      progress: startSegment / totalSegments,
      currentSegment: startSegment + 1,
      totalSegments,
      completedSegments: startSegment,
      resumedFrom,
    });
  }

  const halfStride = stride * 0.5;

  for (let k = startSegment; k < totalSegments; k++) {
    checkAborted();

    const bounds = segmentBounds(k, totalSegments, totalSamples, trainingSamples, stride);
    const { start, end, segmentLength, finalizeLen, nextTailStart, nextTailLen } = bounds;

    // Clear the window past the carried overlap tail from segment k - 1.
    if (carriedTailLen < trainingSamples) {
      for (let t = 0; t < NUM_TRACKS; t++) {
        winLeft[t].fill(0, carriedTailLen);
        winRight[t].fill(0, carriedTailLen);
      }
      winWeights.fill(0, carriedTailLen);
    }

    segLeft.fill(0);
    segRight.fill(0);
    segLeft.set(inputLeft!.subarray(start, end), 0);
    segRight.set(inputRight!.subarray(start, end), 0);

    const segOut = await options.runSegment(segLeft, segRight);
    checkAborted();

    // Exact overlap-add windowing identical to `demucs-web/src/processor.js`.
    for (let i = 0; i < segmentLength; i++) {
      const fadeIn = Math.min(i / halfStride, 1);
      const fadeOut = Math.min((segmentLength - i) / halfStride, 1);
      const w = Math.min(fadeIn, fadeOut);
      for (let t = 0; t < NUM_TRACKS; t++) {
        winLeft[t][i] += segOut.tracks[t].left[i] * w;
        winRight[t][i] += segOut.tracks[t].right[i] * w;
      }
      winWeights[i] += w;
    }

    // Normalize the finalized prefix `[0 .. finalizeLen - 1]` which no future segment touches.
    for (let i = 0; i < finalizeLen; i++) {
      const w = winWeights[i];
      if (w > 0) {
        for (let t = 0; t < NUM_TRACKS; t++) {
          winLeft[t][i] /= w;
          winRight[t][i] /= w;
        }
      }
    }

    const chunk = encodeChunkInt16(winLeft, winRight, finalizeLen, options.hash, k, start);
    const tailOutputs = packTailOutputs(winLeft, winRight, finalizeLen, nextTailLen);
    const tailWeights = packTailWeights(winWeights, finalizeLen, nextTailLen);

    // Shift the exact Float32 overlap tail to the beginning of the rolling window for segment k + 1.
    if (nextTailLen > 0) {
      for (let t = 0; t < NUM_TRACKS; t++) {
        winLeft[t].copyWithin(0, finalizeLen, finalizeLen + nextTailLen);
        winRight[t].copyWithin(0, finalizeLen, finalizeLen + nextTailLen);
      }
      winWeights.copyWithin(0, finalizeLen, finalizeLen + nextTailLen);
    }
    carriedTailLen = nextTailLen;

    const meta: CheckpointMeta = {
      ...signature,
      hash: options.hash,
      completedSegments: k + 1,
      tailStart: nextTailStart,
      tailLength: nextTailLen,
      tailOutputs,
      tailWeights,
      updatedAt: Date.now(),
    };

    if (usingStorage && storage) {
      let committed = false;
      try {
        await storage.commitSegment(meta, chunk);
        committed = true;
      } catch (err) {
        checkAborted();
        const quota = isQuotaError(err);
        if (quota && !prunedOthersForQuota) {
          prunedOthersForQuota = true;
          const evicted = await pruneOtherCheckpoints(storage, options.hash).catch(() => 0);
          if (evicted > 0) {
            try {
              await storage.commitSegment(meta, chunk);
              committed = true;
            } catch {
              committed = false;
            }
          }
        }
        if (!committed) {
          // Recover previously persisted chunks into compact Int16 RAM so separation never fails.
          for (let prevIdx = 0; prevIdx < k; prevIdx++) {
            const prevChunk = await storage.readChunk(options.hash, prevIdx);
            if (!prevChunk) {
              throw new Error("Não foi possível recuperar os segmentos anteriores após falta de espaço.");
            }
            inMemoryChunks[prevIdx] = prevChunk;
          }
          // Only delete the on-disk partial checkpoint when reclaiming space after QuotaExceededError;
          // for non-quota aborts, keep the last durable segment intact in case the tab is closing.
          if (quota) {
            await storage.deleteCheckpoint(options.hash).catch(() => {});
          }
          inMemoryChunks[k] = chunk;
          usingStorage = false;
          emitWarningOnce(quota ? CHECKPOINT_QUOTA_WARNING : CHECKPOINT_STORAGE_WARNING);
        }
      }
    } else {
      inMemoryChunks[k] = chunk;
    }

    const completed = k + 1;
    const finished = completed >= totalSegments;
    options.onProgress?.({
      progress: completed / totalSegments,
      currentSegment: finished ? totalSegments : completed + 1,
      totalSegments,
      completedSegments: completed,
      resumedFrom,
    });
  }

  // Release input references before allocating final output buffers to lower completion peak RAM.
  inputLeft = null;
  inputRight = null;
  options.onSegmentsFinished?.();

  // Assemble exact-length stems (zero redundant trimStereo `.slice()` copy).
  const assembled: [Stereo, Stereo, Stereo, Stereo] = [
    { left: new Float32Array(originalLength), right: new Float32Array(originalLength) },
    { left: new Float32Array(originalLength), right: new Float32Array(originalLength) },
    { left: new Float32Array(originalLength), right: new Float32Array(originalLength) },
    { left: new Float32Array(originalLength), right: new Float32Array(originalLength) },
  ];

  for (let idx = 0; idx < totalSegments; idx++) {
    const chunk = usingStorage && storage ? await storage.readChunk(options.hash, idx) : inMemoryChunks[idx];
    if (!chunk) {
      throw new Error(`Segmento ${idx + 1}/${totalSegments} ausente ao montar as faixas.`);
    }
    decodeChunkInt16(chunk, assembled, originalLength);
    if (!usingStorage) {
      // Allow each in-memory chunk to be GC'd as soon as it is decoded into the output buffers.
      inMemoryChunks[idx] = undefined as unknown as CheckpointChunk;
    }
  }

  return {
    drums: assembled[0],
    bass: assembled[1],
    other: assembled[2],
    vocals: assembled[3],
    usedCheckpoint: usingStorage,
    resumedFrom,
    totalSegments,
  };
}
