import { channelsToStereo, DEMUCS_SAMPLE_RATE, resampleStereo } from "./audio";
import { separateStems, terminateSeparator, type SeparationHandlers, type SeparationOutput } from "./client";
import { reuseCachedStems } from "./cacheReuse";
import { sha256Hex } from "./hash";
import { clearSeparations, listSeparationUsage, readSeparation, separationBytes, writeSeparation, type StoredSeparation } from "./idb";
import { cachedModelBytes, clearModelCache } from "./modelCache";

export type ReadySeparation = SeparationOutput & {
  hash: string;
  fileName: string;
  fromCache: boolean;
  fullMix: AudioBuffer;
  source: ArrayBuffer;
  sourceType: string;
};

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
  const fullMix = await options.context.decodeAudioData(source.slice(0));
  const channels: Float32Array[] = [];
  for (let i = 0; i < fullMix.numberOfChannels; i++) channels.push(fullMix.getChannelData(i).slice());
  const stereo = resampleStereo(channelsToStereo(channels), fullMix.sampleRate, DEMUCS_SAMPLE_RATE);

  const cached = await readSeparation(hash).catch(() => null);
  if (options.cacheOnly && !reuseCachedStems(cached, options.keepFour)) {
    throw new Error("Essa separação ainda não está no cache deste navegador.");
  }
  if (cached && reuseCachedStems(cached, options.keepFour)) {
    options.handlers.onProgress?.(1, 1, 1);
    return {
      cancel: () => {},
      done: Promise.resolve(fromStored(cached, fullMix, options.keepFour)),
    };
  }

  const job = separateStems(stereo.left, stereo.right, options.handlers, options.keepFour);
  const done = job.done.then(async (output) => {
    const record: StoredSeparation = {
      key: "",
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
    record.key = `stems:${hash}`;
    record.bytes = separationBytes(record);
    await writeSeparation(record).catch(() => {});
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
  await Promise.all([clearModelCache().catch(() => {}), clearSeparations().catch(() => {})]);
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
