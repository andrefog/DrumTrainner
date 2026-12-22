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
  onProgress?: (progress: number, currentSegment: number, totalSegments: number) => void;
  onBackend?: (backend: SeparateBackend, threads: number) => void;
};

type WorkerIn = {
  type: "separate";
  left: Float32Array;
  right: Float32Array;
  length: number;
};

type WorkerOut =
  | { type: "backend"; backend: SeparateBackend; threads: number }
  | { type: "download"; loaded: number; total: number }
  | { type: "progress"; progress: number; currentSegment: number; totalSegments: number }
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
  left: Float32Array,
  right: Float32Array,
  handlers: SeparationHandlers,
  keepFour: boolean,
): { cancel: () => void; done: Promise<SeparationOutput> } {
  const current = sharedWorker();
  const padded = padStereo({ left, right }, DEMUCS_WINDOW);
  const sendLeft = padded.stereo.left.slice();
  const sendRight = padded.stereo.right.slice();
  const payload: WorkerIn = { type: "separate", left: sendLeft, right: sendRight, length: padded.length };

  let backend: SeparateBackend = "wasm";
  let settled = false;
  let cancelReject: ((reason?: unknown) => void) | null = null;
  let onMessageRef: ((event: MessageEvent<WorkerOut>) => void) | null = null;

  const done = new Promise<SeparationOutput>((resolve, reject) => {
    cancelReject = reject;
    const onMessage = (event: MessageEvent<WorkerOut>) => {
      const data = event.data;
      if (data.type === "download") handlers.onDownload?.(data.loaded, data.total);
      else if (data.type === "progress") handlers.onProgress?.(data.progress, data.currentSegment, data.totalSegments);
      else if (data.type === "backend") {
        backend = data.backend;
        handlers.onBackend?.(data.backend, data.threads);
      } else if (data.type === "error") {
        if (settled) return;
        settled = true;
        current.removeEventListener("message", onMessage);
        reject(new Error(data.message));
      } else if (data.type === "result") {
        if (settled) return;
        settled = true;
        current.removeEventListener("message", onMessage);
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
    onMessageRef = onMessage;
    current.addEventListener("message", onMessage);
    current.postMessage(payload, [sendLeft.buffer, sendRight.buffer]);
  });

  return {
    done,
    cancel: () => {
      if (settled) return;
      settled = true;
      if (onMessageRef) current.removeEventListener("message", onMessageRef);
      terminateSeparator();
      cancelReject?.(new SeparationCancelledError());
    },
  };
}
