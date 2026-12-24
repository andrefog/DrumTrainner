/// <reference lib="webworker" />
import * as ort from "onnxruntime-web/all";
import type { Stereo } from "./audio";
import { createIndexedDbCheckpointStorage } from "./checkpoint";
import { loadCachedModel, MODEL_URL } from "./modelCache";
import { ortWasmPaths } from "./ortWasm";
import { createOnnxSegmentRunner, separateWithCheckpoints, type SegmentRunner } from "./streamingSeparator";

type InMessage = {
  type: "separate";
  hash: string;
  left: Float32Array;
  right: Float32Array;
  length: number;
};

type OutMessage =
  | { type: "backend"; backend: "webgpu" | "wasm"; threads: number }
  | { type: "download"; loaded: number; total: number }
  | {
      type: "progress";
      progress: number;
      currentSegment: number;
      totalSegments: number;
      completedSegments: number;
      resumedFrom: number;
    }
  | { type: "checkpointWarning"; message: string }
  | { type: "result"; drums: Stereo; bass: Stereo; other: Stereo; vocals: Stereo; length: number }
  | { type: "error"; message: string };

const scope = self as unknown as DedicatedWorkerGlobalScope;

type LoadedRunner = {
  readonly backend: "webgpu" | "wasm";
  readonly runner: SegmentRunner;
};

let runnerReady: Promise<LoadedRunner> | null = null;

scope.onmessage = (event: MessageEvent<InMessage>) => {
  if (event.data?.type !== "separate") return;
  void run(event.data).catch((error: unknown) => {
    post({ type: "error", message: error instanceof Error ? error.message : "Falha na separação." });
  });
};

async function run(message: InMessage) {
  let announcedBackend = false;
  const storage = typeof indexedDB !== "undefined" ? createIndexedDbCheckpointStorage() : null;

  const prepareRunner = async () => {
    const loaded = await ensureRunner();
    if (!announcedBackend) {
      announcedBackend = true;
      post({ type: "backend", backend: loaded.backend, threads: ort.env.wasm.numThreads ?? 1 });
    }
  };

  const runSegment: SegmentRunner = async (segLeft, segRight) => {
    const loaded = await ensureRunner();
    if (!announcedBackend) {
      announcedBackend = true;
      post({ type: "backend", backend: loaded.backend, threads: ort.env.wasm.numThreads ?? 1 });
    }
    return loaded.runner(segLeft, segRight);
  };

  const result = await separateWithCheckpoints({
    hash: message.hash,
    left: message.left,
    right: message.right,
    originalLength: message.length,
    modelId: MODEL_URL,
    prepareRunner,
    runSegment,
    storage,
    onProgress: (info) =>
      post({
        type: "progress",
        progress: info.progress,
        currentSegment: info.currentSegment,
        totalSegments: info.totalSegments,
        completedSegments: info.completedSegments,
        resumedFrom: info.resumedFrom,
      }),
    onCheckpointWarning: (text) => post({ type: "checkpointWarning", message: text }),
    onSegmentsFinished: () => {
      // Allow the transferred input channels (~115 MB for a 5:30 song) to be GC'd before final assembly.
      message.left = new Float32Array(0);
      message.right = new Float32Array(0);
    },
  });

  if (!announcedBackend) {
    post({ type: "backend", backend: "wasm", threads: ort.env.wasm.numThreads ?? 1 });
  }

  const packed = {
    type: "result" as const,
    length: message.length,
    drums: result.drums,
    bass: result.bass,
    other: result.other,
    vocals: result.vocals,
  };
  post(packed, [
    result.drums.left.buffer,
    result.drums.right.buffer,
    result.bass.left.buffer,
    result.bass.right.buffer,
    result.other.left.buffer,
    result.other.right.buffer,
    result.vocals.left.buffer,
    result.vocals.right.buffer,
  ]);
}

function ensureRunner(): Promise<LoadedRunner> {
  if (!runnerReady) {
    runnerReady = loadSessionRunner().catch((error) => {
      runnerReady = null;
      throw error;
    });
  }
  return runnerReady;
}

async function loadSessionRunner(): Promise<LoadedRunner> {
  ort.env.wasm.wasmPaths = ortWasmPaths();
  ort.env.wasm.proxy = false;
  const threads = scope.crossOriginIsolated ? Math.min(4, scope.navigator.hardwareConcurrency || 2) : 1;
  ort.env.wasm.numThreads = threads;

  const model = await loadCachedModel((loaded, total) => {
    post({ type: "download", loaded, total });
  });
  // Pass a Uint8Array view directly instead of `model.slice(0)` to avoid duplicating ~172 MB in RAM.
  const modelBytes = new Uint8Array(model);

  const gpu = await hasWebGpu();
  const primary: "webgpu" | "wasm" = gpu ? "webgpu" : "wasm";
  try {
    const session = await ort.InferenceSession.create(modelBytes, {
      executionProviders: [primary],
      graphOptimizationLevel: "basic",
    });
    return { backend: primary, runner: createOnnxSegmentRunner<ort.Tensor>(ort, session) };
  } catch (error) {
    if (!gpu) throw error;
    const session = await ort.InferenceSession.create(modelBytes, {
      executionProviders: ["wasm"],
      graphOptimizationLevel: "basic",
    });
    return { backend: "wasm", runner: createOnnxSegmentRunner<ort.Tensor>(ort, session) };
  }
}

async function hasWebGpu(): Promise<boolean> {
  const gpu = scope.navigator.gpu;
  if (!gpu) return false;
  try {
    const adapter = await gpu.requestAdapter();
    return adapter != null;
  } catch {
    return false;
  }
}

function post(message: OutMessage, transfer?: Transferable[]) {
  if (transfer) scope.postMessage(message, transfer);
  else scope.postMessage(message);
}
