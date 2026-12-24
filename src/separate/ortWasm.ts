/** jsDelivr copy of onnxruntime-web 1.31.1. The WebGPU wasm is larger than Cloudflare's 25 MiB file cap. */
const DEFAULT_ORT_WASM = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/";

/** Directory (with a trailing slash) that hosts `ort-wasm-simd-threaded*.wasm`. Override with VITE_ORT_WASM_URL. */
export function ortWasmPaths(): string {
  const configured = (import.meta.env.VITE_ORT_WASM_URL as string | undefined)?.trim();
  const base = configured || DEFAULT_ORT_WASM;
  return base.endsWith("/") ? base : `${base}/`;
}
