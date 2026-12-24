import { DEMUCS_WINDOW, mixStereo, padStereo, type Stereo } from "./audio";
import type { SeparateBackend } from "./support";

export type SeparationOutput = {
  backend: SeparateBackend;
  sampleRate: number;
  drums: Stereo;
  noDrums: Stereo;
  bass?: Stereo;
  other?: Stereo;
  vocals?: Stereo;
};

export type SeparationHandlers = {
  onDownload?: (loaded: number, total: number) => void;
  onProgress?: (
    progress: number,
    currentSegment: number,
    totalSegments: number,
    completedSegments?: number,
    resumedFrom?: number,
  ) => void;
  onBackend?: (backend: SeparateBackend, threads: number) => void;
  onCheckpointWarning?: (message: string) => void;
};

type WorkerIn = {
  type: "separate";
  hash: string;
  left: Float32Array;
  right: Float32Array;
  length: number;
};

type WorkerOut =
  | { type: "backend"; backend: SeparateBackend; threads: number }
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

let worker: Worker | null = null;

function sharedWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL("./separate.worker.ts", import.meta.url), { type: "module" });
  }
  return worker;
}

export function terminateSeparator() {
  worker?.terminate();
  worker = null;
}

export class SeparationCancelledError extends Error {
  constructor() {
    super("Separação cancelada.");
    this.name = "SeparationCancelledError";
  }
}

export function separateStems(
  hash: string,
  left: Float32Array,
  right: Float32Array,
  handlers: SeparationHandlers,
  keepFour: boolean,
  originalLength?: number,
): { cancel: () => void; done: Promise<SeparationOutput> } {
  const current = sharedWorker();
  const padded = padStereo({ left, right }, DEMUCS_WINDOW);
  const length = originalLength ?? padded.length;
  // Transfer directly when the arrays already own exact-sized ArrayBuffers to avoid ~115 MB duplicate copies.
  const sendLeft =
    padded.stereo.left.byteOffset === 0 && padded.stereo.left.byteLength === padded.stereo.left.buffer.byteLength
      ? padded.stereo.left
      : padded.stereo.left.slice();
  const sendRight =
    padded.stereo.right.byteOffset === 0 && padded.stereo.right.byteLength === padded.stereo.right.buffer.byteLength
      ? padded.stereo.right
      : padded.stereo.right.slice();
  const payload: WorkerIn = { type: "separate", hash, left: sendLeft, right: sendRight, length };

  let backend: SeparateBackend = "wasm";
  let settled = false;
  let cancelReject: ((reason?: unknown) => void) | null = null;
  let cleanupListeners: (() => void) | null = null;

  const done = new Promise<SeparationOutput>((resolve, reject) => {
    cancelReject = reject;
    const onMessage = (event: MessageEvent<WorkerOut>) => {
      const data = event.data;
      if (data.type === "download") handlers.onDownload?.(data.loaded, data.total);
      else if (data.type === "progress") {
        handlers.onProgress?.(
          data.progress,
          data.currentSegment,
          data.totalSegments,
          data.completedSegments,
          data.resumedFrom,
        );
      } else if (data.type === "checkpointWarning") {
        handlers.onCheckpointWarning?.(data.message);
      } else if (data.type === "backend") {
        backend = data.backend;
        handlers.onBackend?.(data.backend, data.threads);
      } else if (data.type === "error") {
        if (settled) return;
        settled = true;
        cleanupListeners?.();
        reject(new Error(data.message));
      } else if (data.type === "result") {
        if (settled) return;
        settled = true;
        cleanupListeners?.();
        const noDrums = mixStereo([data.bass, data.other, data.vocals]);
        resolve({
          backend,
          sampleRate: 44100,
          drums: data.drums,
          noDrums,
          bass: keepFour ? data.bass : undefined,
          other: keepFour ? data.other : undefined,
          vocals: keepFour ? data.vocals : undefined,
        });
      }
    };
    const onError = (event: ErrorEvent) => {
      if (settled) return;
      settled = true;
      cleanupListeners?.();
      terminateSeparator();
      reject(new Error(event.message || "Falha inesperada no worker de separação."));
    };
    cleanupListeners = () => {
      current.removeEventListener("message", onMessage);
      current.removeEventListener("error", onError);
    };
    current.addEventListener("message", onMessage);
    current.addEventListener("error", onError);
    current.postMessage(payload, [sendLeft.buffer, sendRight.buffer]);
  });

  return {
    done,
    cancel: () => {
      if (settled) return;
      settled = true;
      cleanupListeners?.();
      terminateSeparator();
      cancelReject?.(new SeparationCancelledError());
    },
  };
}
