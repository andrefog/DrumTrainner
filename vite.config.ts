import { execSync } from "node:child_process";
import { createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, statSync, copyFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import type { ProxyOptions } from "vite";
import { defineConfig, type Plugin } from "vitest/config";

function resolveBuildMeta() {
  let version = "0.2.0";
  try {
    const pkg = JSON.parse(readFileSync(path.resolve("package.json"), "utf8")) as { version?: string };
    if (pkg.version) version = pkg.version;
  } catch {
    /* default version */
  }
  let commit = process.env.CF_PAGES_COMMIT_SHA?.trim().slice(0, 7) || "";
  if (!commit) {
    try {
      commit = execSync("git rev-parse --short HEAD", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    } catch {
      commit = "dev";
    }
  }
  return {
    version,
    commit: commit || "dev",
    builtAt: new Date().toISOString(),
  };
}

const buildMeta = resolveBuildMeta();

const isolation = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};

/** Cloudflare Pages rejects a single file over 25 MiB. The JSEP/WebGPU wasm is larger, so it stays on the CDN. */
const MAX_PAGES_FILE = 25 * 1024 * 1024;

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
    generateBundle(_options, bundle) {
      for (const [fileName, output] of Object.entries(bundle)) {
        if (output.type !== "asset" || typeof output.source === "string") continue;
        if (output.source.byteLength > MAX_PAGES_FILE) delete bundle[fileName];
      }
    },
    closeBundle() {
      const out = path.resolve("dist/ort");
      if (!existsSync(ortDir)) return;
      mkdirSync(out, { recursive: true });
      for (const name of readdirSync(ortDir)) {
        if (/^ort-wasm-simd-threaded[\w.-]*\.(wasm|mjs)$/.test(name)) {
          const from = path.join(ortDir, name);
          if (statSync(from).size > MAX_PAGES_FILE) continue;
          copyFileSync(from, path.join(out, name));
        }
      }
    },
  };
}

/**
 * Same-origin fallback for Chorus Encore during `vite` dev. Production uses the
 * Pages Functions at `/enchor-api` and `/enchor-files` (same paths). The page sends
 * COEP `require-corp`, and api.enchor.us answers with
 * `Cross-Origin-Resource-Policy: same-origin`, which the browser rejects.
 * Set `DRUMTRAINNER_ENCHOR_PROXY=0` to leave the dev proxy off.
 */
function enchorDevProxy(): Record<string, ProxyOptions> {
  if (process.env.DRUMTRAINNER_ENCHOR_PROXY === "0") return {};
  const rewrite = (prefix: string) => (path: string) => path.replace(new RegExp(`^${prefix}`), "") || "/";
  return {
    "/enchor-api": {
      target: "https://api.enchor.us",
      changeOrigin: true,
      rewrite: rewrite("/enchor-api"),
    },
    "/enchor-files": {
      target: "https://files.enchor.us",
      changeOrigin: true,
      rewrite: rewrite("/enchor-files"),
    },
  };
}

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(buildMeta.version),
    __APP_BUILD_COMMIT__: JSON.stringify(buildMeta.commit),
    __APP_BUILD_TIME__: JSON.stringify(buildMeta.builtAt),
  },
  plugins: [react(), onnxRuntimeAssets()],
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}"],
  },
  server: {
    port: 5173,
    headers: isolation,
    proxy: enchorDevProxy(),
  },
  preview: {
    headers: isolation,
  },
});
