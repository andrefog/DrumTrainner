import { describe, expect, it } from "vitest";
import { parseChartJson, parseChartText, serializeChart } from "./chartIo";
import { emptyChart } from "./types";

describe("chartIo", () => {
  it("round-trips export and import while preserving notes and metadata", () => {
    const chart = emptyChart("Round Trip");
    chart.artist = "Estúdio";
    chart.bpm = 112;
    chart.notes = [
      { timeSec: 0, bar: 0, beat: 0, voice: "kick", velocity: 110 },
      { timeSec: 0.5, bar: 0, beat: 1, voice: "snare", velocity: 100, hand: "L" },
    ];
    const parsed = parseChartText(serializeChart(chart));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.chart.title).toBe("Round Trip");
    expect(parsed.chart.artist).toBe("Estúdio");
    expect(parsed.chart.bpm).toBe(112);
    expect(parsed.chart.notes).toHaveLength(2);
    expect(parsed.chart.notes[0]?.voice).toBe("kick");
    expect(parsed.chart.notes[1]?.voice).toBe("snare");
    expect(parsed.chart.notes[1]?.hand).toBe("L");
  });

  it("returns friendly PT-BR errors for invalid JSON", () => {
    const broken = parseChartText("{");
    expect(broken.ok).toBe(false);
    if (broken.ok) return;
    expect(broken.errors.join(" ")).toMatch(/JSON/i);

    const invalid = parseChartJson({ version: "1.0", title: "", bpm: 12, notes: [] });
    expect(invalid.ok).toBe(false);
    if (invalid.ok) return;
    expect(invalid.errors.some((item) => /title/i.test(item))).toBe(true);
    expect(invalid.errors.some((item) => /bpm/i.test(item))).toBe(true);
  });

  it("runs the R/L solver when hand is missing and never assigns hand to kick", () => {
    const parsed = parseChartJson({
      version: "1.0",
      title: "Sem mãos",
      artist: "",
      bpm: 100,
      timeSignature: [4, 4],
      sections: [{ id: "s", name: "Verso", startBar: 0, endBar: 0 }],
      notes: [
        { bar: 0, beat: 0, voice: "kick", velocity: 110 },
        { bar: 0, beat: 0, voice: "hihat_closed", velocity: 90 },
        { bar: 0, beat: 1, voice: "snare", velocity: 110 },
        { bar: 0, beat: 2, voice: "kick", velocity: 108, hand: "R" },
      ],
    });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const kick = parsed.chart.notes.filter((note) => note.voice === "kick");
    expect(kick.every((note) => note.hand == null)).toBe(true);
    const hands = parsed.chart.notes.filter((note) => note.voice !== "kick");
    expect(hands.every((note) => note.hand === "R" || note.hand === "L")).toBe(true);
  });
});
