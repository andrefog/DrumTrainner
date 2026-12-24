import { channelsToStereo, DEMUCS_SAMPLE_RATE, DEMUCS_WINDOW, padStereo, resampleStereo, type Stereo } from "./audio";
import { reuseCachedStems } from "./cacheReuse";
import {
  clearCheckpoints,
  deleteCheckpointByHash,
  isQuotaError,
  peekCheckpointSummary,
  type CheckpointSummary,
} from "./checkpoint";
import { separateStems, terminateSeparator, type SeparationHandlers, type SeparationOutput } from "./client";
import { sha256Hex } from "./hash";
import { clearSeparations, listSeparationUsage, readSeparation, separationBytes, writeSeparation, type StoredSeparation } from "./idb";
import { cachedModelBytes, clearModelCache, MODEL_URL } from "./modelCache";

export type ReadySeparation = SeparationOutput & {
  hash: string;
  fileName: string;
  fromCache: boolean;
  fullMix: AudioBuffer;
  source: ArrayBuffer;
  sourceType: string;
};

/**
 * Decodes and resamples the user audio into a transfer-ready 44.1 kHz stereo pair
 * inside a tightly scoped helper so the intermediate `AudioBuffer` (~116 MB for a 5:30 song)
 * is eligible for GC before the separation worker starts.
 */
async function decodeToDemucsStereo(
  context: AudioContext,
  source: ArrayBuffer,
): Promise<{ stereo: Stereo; originalLength: number }> {
  const decoded = await context.decodeAudioData(source.slice(0));
  const channels: Float32Array[] = [];
  for (let i = 0; i < decoded.numberOfChannels; i++) channels.push(decoded.getChannelData(i));
  const resampled = resampleStereo(channelsToStereo(channels), decoded.sampleRate, DEMUCS_SAMPLE_RATE);
  const padded = padStereo(resampled, DEMUCS_WINDOW);
  return { stereo: padded.stereo, originalLength: padded.length };
}

export async function inspectCheckpointForHash(hash: string): Promise<CheckpointSummary | null> {
  return peekCheckpointSummary(hash, MODEL_URL);
}

export async function inspectSeparationCheckpoint(file: File): Promise<CheckpointSummary | null> {
  try {
    const hash = await sha256Hex(await file.arrayBuffer());
    return await inspectCheckpointForHash(hash);
  } catch {
    return null;
  }
}

export async function persistSeparationAndCleanupCheckpoint(options: {
  record: StoredSeparation;
  hash: string;
  writeStems?: (record: StoredSeparation) => Promise<void>;
  deleteCheckpoint?: (hash: string) => Promise<void>;
}): Promise<boolean> {
  const write = options.writeStems ?? writeSeparation;
  const removeCheckpoint = options.deleteCheckpoint ?? deleteCheckpointByHash;

  try {
    await write(options.record);
    await removeCheckpoint(options.hash).catch(() => {});
    return true;
  } catch (err) {
    if (isQuotaError(err)) {
      // Final stems are already in memory; reclaim checkpoint space (~236 MB) and retry once.
      await removeCheckpoint(options.hash).catch(() => {});
      try {
        await write(options.record);
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }
}

export async function separateFile(options: {
  file: File;
  context: AudioContext;
  keepFour: boolean;
  handlers: SeparationHandlers;
  /** Resolve only when this audio is already in the stem cache. */
  cacheOnly?: boolean;
}): Promise<{ cancel: () => void; done: Promise<ReadySeparation> }> {
  const source = await options.file.arrayBuffer();
  const hash = await sha256Hex(source);

  const cached = await readSeparation(hash).catch(() => null);
  if (options.cacheOnly && !reuseCachedStems(cached, options.keepFour)) {
    throw new Error("Essa separação ainda não está no cache deste navegador.");
  }
  if (cached && reuseCachedStems(cached, options.keepFour)) {
    const fullMix = await options.context.decodeAudioData(source.slice(0));
    void deleteCheckpointByHash(hash).catch(() => {});
    options.handlers.onProgress?.(1, 1, 1, 1, 0);
    return {
      cancel: () => {},
      done: Promise.resolve(fromStored(cached, fullMix, options.keepFour)),
    };
  }

  const { stereo, originalLength } = await decodeToDemucsStereo(options.context, source);
  const job = separateStems(hash, stereo.left, stereo.right, options.handlers, options.keepFour, originalLength);
  const done = job.done.then(async (output) => {
    const fullMix = await options.context.decodeAudioData(source.slice(0));
    const record: StoredSeparation = {
      key: `stems:${hash}`,
      hash,
      fileName: options.file.name,
      createdAt: Date.now(),
      sampleRate: DEMUCS_SAMPLE_RATE,
      samples: output.drums.left.length,
      drums: output.drums,
      noDrums: output.noDrums,
      bass: output.bass,
      other: output.other,
      vocals: output.vocals,
      source: source.byteLength <= 80 * 1024 * 1024 ? source : undefined,
      sourceType: options.file.type,
      bytes: 0,
    };
    record.bytes = separationBytes(record);
    await persistSeparationAndCleanupCheckpoint({ record, hash });
    return { ...output, hash, fileName: options.file.name, fromCache: false, fullMix, source, sourceType: options.file.type };
  });
  return { cancel: job.cancel, done };
}

export async function localCacheUsage(): Promise<{ modelBytes: number; stemBytes: number; songs: number }> {
  const [modelBytes, stems] = await Promise.all([
    cachedModelBytes().catch(() => 0),
    listSeparationUsage().catch(() => ({ songs: 0, bytes: 0 })),
  ]);
  return { modelBytes, stemBytes: stems.bytes, songs: stems.songs };
}

export async function clearLocalCache(): Promise<void> {
  terminateSeparator();
  await Promise.all([
    clearModelCache().catch(() => {}),
    clearSeparations().catch(() => {}),
    clearCheckpoints().catch(() => {}),
  ]);
}

function fromStored(record: StoredSeparation, fullMix: AudioBuffer, keepFour: boolean): ReadySeparation {
  const drums = record.drums;
  const noDrums = record.noDrums;
  return {
    backend: "wasm",
    sampleRate: record.sampleRate,
    drums,
    noDrums,
    bass: keepFour ? record.bass : undefined,
    other: keepFour ? record.other : undefined,
    vocals: keepFour ? record.vocals : undefined,
    hash: record.hash,
    fileName: record.fileName,
    fromCache: true,
    fullMix,
    source: record.source ?? new ArrayBuffer(0),
    sourceType: record.sourceType ?? "",
  };
}
