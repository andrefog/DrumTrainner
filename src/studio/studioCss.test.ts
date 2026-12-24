import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("studio CSS contrast tokens and overlay layering", () => {
  it("uses explicit --dt-controls-tab-* tokens for active and inactive filter pills", () => {
    const studioCss = readFileSync(resolve(process.cwd(), "src/studio/studio.css"), "utf8");
    expect(studioCss).toContain("--dt-controls-tab-active-bg");
    expect(studioCss).toContain("--dt-controls-tab-active-text");
    expect(studioCss).toContain("--dt-controls-tab-inactive-bg");
    expect(studioCss).toContain("--dt-controls-tab-inactive-text");
    expect(studioCss).not.toContain("--dt-tab-active-bg");
  });

  it("layers StudioScreen above WaitModeScreen and EditScopeModal above both", () => {
    const studioCss = readFileSync(resolve(process.cwd(), "src/studio/studio.css"), "utf8");
    const waitCss = readFileSync(resolve(process.cwd(), "src/styles/waitMode.css"), "utf8");
    const modalCss = readFileSync(resolve(process.cwd(), "src/studio/editScopeModal.css"), "utf8");

    const studioZ = Number(studioCss.match(/\.studio-screen\s*\{[^}]*z-index:\s*(\d+)/)?.[1] ?? 0);
    const waitZ = Number(waitCss.match(/\.wm-screen\s*\{[^}]*z-index:\s*(\d+)/)?.[1] ?? 0);
    const modalZ = Number(modalCss.match(/\.studio-scope-backdrop\s*\{[^}]*z-index:\s*(\d+)/)?.[1] ?? 0);

    expect(waitZ).toBeGreaterThan(0);
    expect(studioZ).toBeGreaterThan(waitZ);
    expect(modalZ).toBeGreaterThan(studioZ);
  });
});
