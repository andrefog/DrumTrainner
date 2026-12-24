import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const PUBLIC_DIR = resolve(process.cwd(), "public");

function readPngDimensions(filePath: string): { width: number; height: number } {
  const buf = readFileSync(filePath);
  // PNG magic signature: 89 50 4E 47 0D 0A 1A 0A
  expect(buf.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

describe("PWA manifest & icons", () => {
  it("provides a valid manifest.webmanifest configured for fullscreen landscape tablets", () => {
    const manifestPath = resolve(PUBLIC_DIR, "manifest.webmanifest");
    expect(existsSync(manifestPath)).toBe(true);

    const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
      name: string;
      short_name: string;
      display: string;
      display_override?: string[];
      orientation: string;
      start_url: string;
      scope: string;
      background_color: string;
      theme_color: string;
      icons: Array<{ src: string; sizes: string; type: string }>;
    };

    expect(manifest.name).toBe("DrumTrainer");
    expect(manifest.short_name).toBe("DrumTrainer");
    expect(manifest.display).toBe("fullscreen");
    expect(manifest.display_override).toContain("fullscreen");
    expect(manifest.orientation).toBe("landscape");
    expect(manifest.start_url).toBe("/");
    expect(manifest.scope).toBe("/");
    expect(manifest.background_color).toMatch(/^#[0-9a-fA-F]{6}$/);
    expect(manifest.theme_color).toMatch(/^#[0-9a-fA-F]{6}$/);

    const icon192 = manifest.icons.find((i) => i.sizes === "192x192");
    const icon512 = manifest.icons.find((i) => i.sizes === "512x512");
    expect(icon192).toBeDefined();
    expect(icon512).toBeDefined();

    const p192 = resolve(PUBLIC_DIR, icon192!.src.replace(/^\//, ""));
    const p512 = resolve(PUBLIC_DIR, icon512!.src.replace(/^\//, ""));
    expect(existsSync(p192)).toBe(true);
    expect(existsSync(p512)).toBe(true);
    expect(readPngDimensions(p192)).toEqual({ width: 192, height: 192 });
    expect(readPngDimensions(p512)).toEqual({ width: 512, height: 512 });
  });
});
