import { describe, expect, it } from "vitest";
import { formatHudScore, hudFeedback, songProgressRatio } from "./hudFeedback";

describe("hud feedback", () => {
  it("shows a gentle Ops outside Pro mode and keeps ERRO in Pro mode", () => {
    const shared = { judgment: "ERRO", judgmentClass: "miss", theme: "kids-sky" as const, msText: "Δ +120 ms" };
    expect(hudFeedback({ ...shared, pro: false })).toEqual({ word: "Ops!", tone: "oops", offset: "" });
    expect(hudFeedback({ ...shared, pro: true })).toEqual({ word: "ERRO!", tone: "miss", offset: "+120 ms" });
  });

  it("pairs the timing offset with the hit word on Dark and Claro", () => {
    const hit = { judgment: "PERFEITO", judgmentClass: "perfect", pro: false, msText: "Δ +12 ms" };
    expect(hudFeedback({ ...hit, theme: "studio-dark" })).toEqual({ word: "PERFEITO!", tone: "perfect", offset: "+12 ms" });
    expect(hudFeedback({ ...hit, theme: "studio-light" }).offset).toBe("+12 ms");
  });

  it("hides the offset on Infantil until Pro mode", () => {
    const hit = { judgment: "PERFEITO", judgmentClass: "perfect", theme: "kids-pink-pop" as const, msText: "Δ +12 ms" };
    expect(hudFeedback({ ...hit, pro: false }).offset).toBe("");
    expect(hudFeedback({ ...hit, pro: true }).offset).toBe("+12 ms");
  });

  it("stays quiet before the first judgment", () => {
    expect(hudFeedback({ judgment: "—", judgmentClass: "", pro: false, theme: "studio-dark", msText: "Δ 0 ms" })).toEqual({
      word: "",
      tone: "",
      offset: "",
    });
  });

  it("formats the score in Brazilian Portuguese and clamps progress", () => {
    expect(formatHudScore(1420)).toBe("1.420");
    expect(songProgressRatio(30, 120)).toBe(0.25);
    expect(songProgressRatio(200, 120)).toBe(1);
    expect(songProgressRatio(10, 0)).toBe(0);
  });
});