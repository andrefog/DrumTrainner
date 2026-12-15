/// <reference lib="webworker" />
import { DemucsProcessor } from "demucs-web";
import * as ort from "onnxruntime-web/all";
import { trimStereo, type Stereo } from "./audio";
import { loadCachedModel } from "./modelCache";
import { ortWasmPaths } from "./ortWasm";

type InMessage = {
  type: "separate";
  left: Float32Array;
  right: Float32Array;
  length: number;
};

type OutMessage =
  | { type: "backend"; backend: "webgpu" | "wasm"; threads: number }
  | { type: "download"; loaded: number; total: number }
  | { type: "progress"; progress: number; currentSegment: number; totalSegments: number }
  | { type: "result"; drums: Stereo; bass: Stereo; other: Stereo; vocals: Stereo; length: number }
  | { type: "error"; message: string };

const scope = self as unknown as DedicatedWorkerGlobalScope;
let backendReady: Promise<"webgpu" | "wasm"> | null = null;
let processor: DemucsProcessor | null = null;

scope.onmessage = (event: MessageEvent<InMessage>) => {
  if (event.data?.type !== "separate") return;
  void run(event.data).catch((error: unknown) => {
    post({ type: "error", message: error instanceof Error ? error.message : "Falha na separação." });
  });
};

async function run(message: InMessage) {
  const backend = await ensureModel();
  if (!processor) throw new Error("Modelo não carregou.");
  post({ type: "backend", backend, threads: ort.env.wasm.numThreads ?? 1 });
  const result = await processor.separate(message.left, message.right);
  const length = message.length;
  const drums = trimStereo(result.drums, length);
  const bass = trimStereo(result.bass, length);
  const other = trimStereo(result.other, length);
  const vocals = trimStereo(result.vocals, length);
  const packed = { type: "result" as const, length, drums, bass, other, vocals };
  post(packed, [drums.left.buffer, drums.right.buffer, bass.left.buffer, bass.right.buffer, other.left.buffer, other.right.buffer, vocals.left.buffer, vocals.right.buffer]);
}

function ensureModel(): Promise<"webgpu" | "wasm"> {
  if (!backendReady) backendReady = loadModel();
  return backendReady;
}

async function loadModel(): Promise<"webgpu" | "wasm"> {
  ort.env.wasm.wasmPaths = ortWasmPaths();
  ort.env.wasm.proxy = false;
  const threads = scope.crossOriginIsolated ? Math.min(4, scope.navigator.hardwareConcurrency || 2) : 1;
  ort.env.wasm.numThreads = threads;

  const model = await loadCachedModel((loaded, total) => {
    post({ type: "download", loaded, total });
  });

  const gpu = await hasWebGpu();
  const providers: Array<"webgpu" | "wasm"> = gpu ? ["webgpu", "wasm"] : ["wasm"];
  try {
    processor = createProcessor(providers[0] === "webgpu" ? ["webgpu"] : ["wasm"]);
    await processor.loadModel(model.slice(0));
    return providers[0] === "webgpu" ? "webgpu" : "wasm";
  } catch (error) {
    if (!gpu) throw error;
    processor = createProcessor(["wasm"]);
    await processor.loadModel(model.slice(0));
    return "wasm";
  }
}

function createProcessor(executionProviders: Array<"webgpu" | "wasm">): DemucsProcessor {
  return new DemucsProcessor({
    ort,
    sessionOptions: { executionProviders },
    onProgress: (info) => post({ type: "progress", ...info }),
    onLog: () => {},
  });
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
