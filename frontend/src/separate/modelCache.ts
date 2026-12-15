/** Hugging Face copy of HTDemucs ONNX. Same URL as `demucs-web` `CONSTANTS.DEFAULT_MODEL_URL`. */
const DEFAULT_MODEL_URL =
  "https://huggingface.co/timcsy/demucs-web-onnx/resolve/main/htdemucs_embedded.onnx";

/** Override with VITE_DEMUCS_MODEL_URL when the weights should not come from the default host. */
export const MODEL_URL = (import.meta.env.VITE_DEMUCS_MODEL_URL as string | undefined)?.trim() || DEFAULT_MODEL_URL;
export const MODEL_CACHE = "drumtrainner-htdemucs-v1";

export async function cachedModelBytes(): Promise<number> {
  if (typeof caches === "undefined") return 0;
  const cache = await caches.open(MODEL_CACHE);
  const hit = await cache.match(MODEL_URL);
  if (!hit) return 0;
  const blob = await hit.blob();
  return blob.size;
}

export async function clearModelCache(): Promise<void> {
  if (typeof caches === "undefined") return;
  await caches.delete(MODEL_CACHE);
}

/** Fetch the ONNX weights once and keep them in the Cache API. Not stored in the repo. */
export async function loadCachedModel(
  onProgress: (loaded: number, total: number) => void,
): Promise<ArrayBuffer> {
  const cache = await caches.open(MODEL_CACHE);
  const hit = await cache.match(MODEL_URL);
  if (hit) {
    const buffer = await hit.arrayBuffer();
    onProgress(buffer.byteLength, buffer.byteLength);
    return buffer;
  }

  const response = await fetch(MODEL_URL, { mode: "cors", credentials: "omit" });
  if (!response.ok || !response.body) {
    throw new Error(`Não foi possível baixar o modelo HTDemucs (${response.status}).`);
  }
  const total = Number(response.headers.get("Content-Length")) || 0;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  for (;;) {
    const step = await reader.read();
    if (step.done) break;
    chunks.push(step.value);
    loaded += step.value.byteLength;
    onProgress(loaded, total || loaded);
  }
  const combined = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const buffer = combined.buffer;
  await cache.put(
    MODEL_URL,
    new Response(buffer.slice(0), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Length": String(buffer.byteLength),
      },
    }),
  );
  return buffer;
}
