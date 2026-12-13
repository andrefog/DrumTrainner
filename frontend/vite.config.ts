import { createReadStream, existsSync, mkdirSync, readdirSync, statSync, copyFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vitest/config";

const isolation = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};

const ortDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "node_modules/onnxruntime-web/dist");

/** Serve ONNX Runtime's wasm next to the app so COEP can load it same-origin. The Demucs weights are not copied. */
function onnxRuntimeAssets(): Plugin {
  const serve = (url: string | undefined) => {
    const name = path.basename(url?.split("?")[0] ?? "");
    if (!/^ort-wasm-simd-threaded[\w.-]*\.(wasm|mjs)$/.test(name)) return null;
    const file = path.join(ortDir, name);
    return existsSync(file) ? file : null;
  };
  return {
    name: "onnxruntime-assets",
    configureServer(server) {
      server.middlewares.use("/ort", (req, res, next) => {
        const file = serve(req.url);
        if (!file) return next();
        res.setHeader("Content-Type", file.endsWith(".wasm") ? "application/wasm" : "text/javascript");
        res.setHeader("Content-Length", String(statSync(file).size));
        Object.entries(isolation).forEach(([key, value]) => res.setHeader(key, value));
        createReadStream(file).pipe(res);
      });
    },
    closeBundle() {
      const out = path.resolve("dist/ort");
      if (!existsSync(ortDir)) return;
      mkdirSync(out, { recursive: true });
      for (const name of readdirSync(ortDir)) {
        if (/^ort-wasm-simd-threaded[\w.-]*\.(wasm|mjs)$/.test(name)) {
          copyFileSync(path.join(ortDir, name), path.join(out, name));
        }
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), onnxRuntimeAssets()],
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
  server: {
    port: 5173,
    headers: isolation,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
      },
      "/storage": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
      },
    },
  },
  preview: {
    headers: isolation,
  },
});
